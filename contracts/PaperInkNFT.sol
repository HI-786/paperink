// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721URIStorage} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import {ERC2981} from "@openzeppelin/contracts/token/common/ERC2981.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

interface IInk {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function permit(address owner, address spender, uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s) external;
}

/// @title PaperInk Artworks - drawings that earned enough likes to be minted
contract PaperInkNFT is ERC721URIStorage, ERC2981, EIP712, Ownable {
    enum Tier { Common, Rare, Legendary }

    bytes32 private constant MINT_TYPEHASH =
        keccak256("Mint(address artist,bytes32 artHash,uint8 tier,string uri,uint256 deadline)");
    /// @dev Minting fees go here, so nobody can spend them again.
    address public constant BURN_ADDRESS = 0x000000000000000000000000000000000000dEaD;
    uint96 public constant ROYALTY_BPS = 500; // 5% to the artist

    IInk public immutable ink;
    address public signer;
    uint256 public totalMinted;
    uint256[3] public mintFee = [20 ether, 50 ether, 100 ether];

    mapping(uint256 tokenId => Tier) public tierOf;
    mapping(uint256 tokenId => address) public artistOf;
    mapping(uint256 tokenId => bytes32) public artHashOf;
    /// @notice Token for a drawing's fingerprint, or 0 if it was never minted.
    mapping(bytes32 artHash => uint256) public tokenOfArt;

    event ArtMinted(uint256 indexed tokenId, address indexed artist, bytes32 indexed artHash, Tier tier);
    event SignerChanged(address signer);
    event MintFeeChanged(Tier tier, uint256 fee);

    error AlreadyMinted();
    error BadSignature();
    error Expired();
    error PaymentFailed();
    error ZeroAddress();

    constructor(address ink_, address signer_) ERC721("PaperInk Artwork", "PAPER") EIP712("PaperInkNFT", "1") Ownable(msg.sender) {
        if (ink_ == address(0) || signer_ == address(0)) revert ZeroAddress();
        ink = IInk(ink_);
        signer = signer_;
    }

    /// @notice Mint an approved drawing. Requires an INK allowance for the fee.
    function mint(bytes32 artHash, Tier tier, string calldata uri, uint256 deadline, bytes calldata signature)
        public
        returns (uint256 tokenId)
    {
        if (block.timestamp > deadline) revert Expired();
        if (tokenOfArt[artHash] != 0) revert AlreadyMinted();
        bytes32 digest = _hashTypedDataV4(
            keccak256(abi.encode(MINT_TYPEHASH, msg.sender, artHash, uint8(tier), keccak256(bytes(uri)), deadline))
        );
        if (ECDSA.recover(digest, signature) != signer) revert BadSignature();

        tokenId = ++totalMinted;
        tokenOfArt[artHash] = tokenId;
        artHashOf[tokenId] = artHash;
        artistOf[tokenId] = msg.sender;
        tierOf[tokenId] = tier;
        _setTokenRoyalty(tokenId, msg.sender, ROYALTY_BPS);

        if (!ink.transferFrom(msg.sender, BURN_ADDRESS, mintFee[uint8(tier)])) revert PaymentFailed();
        _mint(msg.sender, tokenId);
        _setTokenURI(tokenId, uri);
        emit ArtMinted(tokenId, msg.sender, artHash, tier);
    }

    /// @notice Same as mint, but uses a free signature instead of a separate approve transaction.
    function mintWithPermit(
        bytes32 artHash, Tier tier, string calldata uri, uint256 deadline, bytes calldata signature,
        uint256 fee, uint256 permitDeadline, uint8 v, bytes32 r, bytes32 s
    ) external returns (uint256) {
        // A permit already used by someone else still leaves the allowance in place.
        try ink.permit(msg.sender, address(this), fee, permitDeadline, v, r, s) {} catch {}
        return mint(artHash, tier, uri, deadline, signature);
    }

    function setSigner(address signer_) external onlyOwner {
        if (signer_ == address(0)) revert ZeroAddress();
        signer = signer_;
        emit SignerChanged(signer_);
    }

    function setMintFee(Tier tier, uint256 fee) external onlyOwner {
        mintFee[uint8(tier)] = fee;
        emit MintFeeChanged(tier, fee);
    }

    function supportsInterface(bytes4 id) public view override(ERC721URIStorage, ERC2981) returns (bool) {
        return super.supportsInterface(id);
    }
}
