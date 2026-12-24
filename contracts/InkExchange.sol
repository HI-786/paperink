// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title InkExchange - swap POL for INK and back at a fixed rate
/// @notice Selling is limited per wallet and per day, so free game rewards cannot empty the reserve.
contract InkExchange is Ownable, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant MAX_FEE_BPS = 1_000; // the sell fee can never exceed 10%

    IERC20 public immutable ink;
    uint256 public inkPerPol = 100;
    uint256 public sellFeeBps = 200; // 2%
    uint256 public walletDailySellCap = 200 ether;
    uint256 public totalDailySellCap = 1_000 ether;
    mapping(uint256 day => uint256) public soldOnDay;
    mapping(uint256 day => mapping(address wallet => uint256)) public soldByWallet;

    event InkBought(address indexed buyer, uint256 polIn, uint256 inkOut);
    event InkSold(address indexed seller, uint256 inkIn, uint256 polOut);
    event SettingsChanged(uint256 inkPerPol, uint256 sellFeeBps, uint256 walletDailySellCap, uint256 totalDailySellCap);
    event ReserveAdded(address indexed from, uint256 amount);

    error ZeroAmount();
    error PriceMoved();
    error NotEnoughInk();
    error NotEnoughPol();
    error DailyLimit();
    error BadSettings();
    error TransferFailed();

    constructor(address ink_) payable Ownable(msg.sender) {
        ink = IERC20(ink_);
    }

    receive() external payable {
        emit ReserveAdded(msg.sender, msg.value);
    }

    function quoteBuy(uint256 polIn) public view returns (uint256) {
        return polIn * inkPerPol;
    }

    function quoteSell(uint256 inkIn) public view returns (uint256) {
        uint256 gross = inkIn / inkPerPol;
        return gross - (gross * sellFeeBps) / 10_000;
    }

    /// @notice INK the wallet can still sell today.
    function sellAllowance(address wallet) external view returns (uint256) {
        uint256 day = block.timestamp / 1 days;
        uint256 a = _left(walletDailySellCap, soldByWallet[day][wallet]);
        uint256 b = _left(totalDailySellCap, soldOnDay[day]);
        return a < b ? a : b;
    }

    function buyInk(uint256 minInkOut) external payable whenNotPaused nonReentrant {
        if (msg.value == 0) revert ZeroAmount();
        uint256 out = quoteBuy(msg.value);
        if (out < minInkOut) revert PriceMoved();
        if (ink.balanceOf(address(this)) < out) revert NotEnoughInk();
        ink.safeTransfer(msg.sender, out);
        emit InkBought(msg.sender, msg.value, out);
    }

    /// @notice Sell INK for POL. Requires an INK allowance.
    function sellInk(uint256 inkIn, uint256 minPolOut) public whenNotPaused nonReentrant {
        uint256 out = quoteSell(inkIn);
        if (out == 0) revert ZeroAmount();
        if (out < minPolOut) revert PriceMoved();
        if (address(this).balance < out) revert NotEnoughPol();

        uint256 day = block.timestamp / 1 days;
        soldByWallet[day][msg.sender] += inkIn;
        soldOnDay[day] += inkIn;
        if (soldByWallet[day][msg.sender] > walletDailySellCap || soldOnDay[day] > totalDailySellCap) revert DailyLimit();

        ink.safeTransferFrom(msg.sender, address(this), inkIn);
        _sendPol(msg.sender, out);
        emit InkSold(msg.sender, inkIn, out);
    }

    /// @notice Same as sellInk, but uses a free signature instead of a separate approve transaction.
    function sellInkWithPermit(uint256 inkIn, uint256 minPolOut, uint256 deadline, uint8 v, bytes32 r, bytes32 s) external {
        try IERC20Permit(address(ink)).permit(msg.sender, address(this), inkIn, deadline, v, r, s) {} catch {}
        sellInk(inkIn, minPolOut);
    }

    function setSettings(uint256 rate, uint256 feeBps, uint256 walletCap, uint256 totalCap) external onlyOwner {
        if (rate == 0 || feeBps > MAX_FEE_BPS) revert BadSettings();
        inkPerPol = rate;
        sellFeeBps = feeBps;
        walletDailySellCap = walletCap;
        totalDailySellCap = totalCap;
        emit SettingsChanged(rate, feeBps, walletCap, totalCap);
    }

    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }

    function withdrawPol(uint256 amount) external onlyOwner { _sendPol(owner(), amount); }
    function withdrawInk(uint256 amount) external onlyOwner { ink.safeTransfer(owner(), amount); }

    function _sendPol(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    function _left(uint256 cap, uint256 used) private pure returns (uint256) {
        return used >= cap ? 0 : cap - used;
    }
}
