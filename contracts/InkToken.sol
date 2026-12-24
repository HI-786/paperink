// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

/// @title INK - the PaperInk game currency
/// @notice Players earn INK through signed rewards and burn it in the game shop.
contract InkToken is ERC20, ERC20Permit, Ownable {
    uint256 public constant INITIAL_SUPPLY = 1_000_000 ether;
    uint256 public constant MAX_SUPPLY = 10_000_000 ether;
    bytes32 private constant REWARD_TYPEHASH =
        keccak256("Reward(address player,uint256 amount,bytes32 claimId)");

    /// @notice Game server key. It can approve rewards but holds no funds.
    address public signer;
    /// @notice Most INK that rewards can create per day, even if the signer key leaks.
    uint256 public dailyRewardCap = 20_000 ether;
    mapping(uint256 day => uint256) public rewardsOnDay;
    mapping(bytes32 claimId => bool) public claimUsed;
    /// @notice INK each player burned for a shop order.
    mapping(address player => mapping(bytes32 orderId => uint256)) public orderPayment;

    event RewardClaimed(address indexed player, uint256 amount, bytes32 indexed claimId);
    event InkSpent(address indexed player, uint256 amount, bytes32 indexed orderId);
    event SignerChanged(address signer);
    event DailyRewardCapChanged(uint256 cap);

    error AlreadyClaimed();
    error BadSignature();
    error DailyCapReached();
    error MaxSupplyReached();
    error AlreadyPaid();
    error ZeroAmount();
    error ZeroAddress();

    constructor(address signer_) ERC20("PaperInk", "INK") ERC20Permit("PaperInk") Ownable(msg.sender) {
        if (signer_ == address(0)) revert ZeroAddress();
        signer = signer_;
        _mint(msg.sender, INITIAL_SUPPLY);
    }

    /// @notice Collect a reward that the game server approved for the caller.
    function claimReward(uint256 amount, bytes32 claimId, bytes calldata signature) external {
        if (claimUsed[claimId]) revert AlreadyClaimed();
        bytes32 digest = _hashTypedDataV4(keccak256(abi.encode(REWARD_TYPEHASH, msg.sender, amount, claimId)));
        if (ECDSA.recover(digest, signature) != signer) revert BadSignature();

        uint256 today = block.timestamp / 1 days;
        if (rewardsOnDay[today] + amount > dailyRewardCap) revert DailyCapReached();
        if (totalSupply() + amount > MAX_SUPPLY) revert MaxSupplyReached();

        claimUsed[claimId] = true;
        rewardsOnDay[today] += amount;
        _mint(msg.sender, amount);
        emit RewardClaimed(msg.sender, amount, claimId);
    }

    /// @notice Burn INK to pay for a shop order.
    function spend(uint256 amount, bytes32 orderId) external {
        if (amount == 0) revert ZeroAmount();
        if (orderPayment[msg.sender][orderId] != 0) revert AlreadyPaid();
        orderPayment[msg.sender][orderId] = amount;
        _burn(msg.sender, amount);
        emit InkSpent(msg.sender, amount, orderId);
    }

    function setSigner(address signer_) external onlyOwner {
        if (signer_ == address(0)) revert ZeroAddress();
        signer = signer_;
        emit SignerChanged(signer_);
    }

    function setDailyRewardCap(uint256 cap) external onlyOwner {
        dailyRewardCap = cap;
        emit DailyRewardCapChanged(cap);
    }
}
