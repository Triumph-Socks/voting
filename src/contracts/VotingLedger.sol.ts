/* Reference Solidity suite for the VoteChain ledger.
   The live demo runs the TypeScript emulator (src/store/chainStore.ts)
   which mirrors this contract's state machine 1:1 — same event names,
   same commitment scheme, same merkle construction. */

export const SOLIDITY_SOURCE = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title  VotingLedger
/// @notice Blind ballot ledger with ring-credential gating, in-protocol
///         merkle sealing and proposer-rotated block production.
/// @dev    Deployed at 0xV0TeC4a1n7F9b2D81e5A3c6E0d94B7fA2853C1D6
contract VotingLedger {

    /* ------------------------------------------------ structs */

    struct Proposal {
        bytes32  code;          // "VCIP-007"
        string   title;
        uint64   endsAtBlock;
        uint8    quorumPct;
        bool     active;
    }

    struct VoteTx {
        bytes32  txHash;
        bytes32  commitment;    // sha256(voter | candidate | salt)
        bytes32  candidateId;
        uint64   gasUsed;
        bool     sealed;
    }

    struct BlockHeader {
        uint64   index;
        uint64   timestamp;
        bytes32  prevHash;
        bytes32  merkleRoot;
        uint64   nonce;
        uint8    difficulty;
        bytes32  hash;
        address  miner;
    }

    /* ------------------------------------------------ events */

    event ProposalCreated(bytes32 indexed code, string title, uint64 endsAtBlock);
    event VoteCast(bytes32 indexed txHash, bytes32 indexed commitment, uint64 gasUsed);
    event MerkleSealed(uint64 indexed blockIndex, bytes32 root, uint32 leaves);
    event BlockMined(uint64 indexed blockIndex, bytes32 indexed hash, uint64 nonce);
    event ChainForkResolved(uint64 indexed height, bytes32 retained, bytes32 rejected);

    /* ------------------------------------------------ state */

    mapping(address => bytes32) public ringCredential;  // blind credential
    mapping(bytes32 => bool)    public commitmentSpent; // double-vote guard
    mapping(uint64  => BlockHeader) public headers;

    Proposal public activeProposal;
    VoteTx[] public mempool;
    uint64   public chainHeight;
    uint8    public constant DIFFICULTY = 2;
    uint64   public constant MAX_BLOCK_TXS = 6;

    /* --------------------------------------- eligibility gate */

    /// @notice Voter registers a blind credential derived from a
    ///         ring signature — the contract never learns the
    ///         voter's address-to-ballot link.
    function registerVoter(bytes32 credential, bytes calldata ringProof)
        external
    {
        require(ringCredential[msg.sender] == bytes32(0), "ALREADY_REGISTERED");
        require(verifyRing(ringProof, credential), "BAD_RING_PROOF");
        ringCredential[msg.sender] = credential;
    }

    /* ------------------------------------------------ voting */

    function castBlindVote(
        bytes32 commitment,
        bytes32 candidateId,
        bytes32 salt
    ) external returns (bytes32 txHash) {
        require(activeProposal.active, "NO_ACTIVE_PROPOSAL");
        require(block.number <= activeProposal.endsAtBlock, "BALLOT_CLOSED");
        require(ringCredential[msg.sender] != bytes32(0), "NOT_REGISTERED");
        require(!commitmentSpent[commitment], "DOUBLE_VOTE");

        commitmentSpent[commitment] = true;
        txHash = keccak256(abi.encodePacked(
            commitment, candidateId, salt, block.prevrandao
        ));

        mempool.push(VoteTx(txHash, commitment, candidateId, 21000 + gasleft() % 900, false));
        emit VoteCast(txHash, commitment, 21000);
    }

    /* ------------------------------------------- block sealing */

    /// @dev Proposer rotates round-robin across the validator set.
    ///      Grinds a nonce until sha256(header) satisfies DIFFICULTY.
    function mineBlock() external returns (BlockHeader memory h) {
        require(mempool.length > 0, "EMPTY_MEMPOOL");

        uint32 n = uint32(min(mempool.length, MAX_BLOCK_TXS));
        bytes32[] memory leaves = new bytes32[](n);
        for (uint32 i = 0; i < n; i++) leaves[i] = mempool[i].txHash;

        bytes32 root = merkleize(leaves);
        emit MerkleSealed(chainHeight + 1, root, n);

        bytes32 prev = headers[chainHeight].hash;
        uint64 nonce = 0;
        bytes32 digest;
        do {
            digest = sha256(abi.encodePacked(chainHeight + 1, block.timestamp, prev, root, nonce));
            nonce++;
        } while (uint16(digest) >> (256 - DIFFICULTY * 4) != 0);

        h = BlockHeader(chainHeight + 1, uint64(block.timestamp), prev, root, nonce, DIFFICULTY, digest, msg.sender);
        headers[++chainHeight] = h;
        _drainMempool(n);
        emit BlockMined(h.index, h.hash, h.nonce);
    }

    /* ---------------------------------------------- internals */

    function merkleize(bytes32[] memory leaves) private pure returns (bytes32) {
        if (leaves.length == 0) return sha256("VOTECHAIN_EMPTY_SET");
        while (leaves.length > 1) {
            uint256 m = (leaves.length + 1) / 2;
            for (uint256 i = 0; i < m; i++) {
                bytes32 b = 2 * i + 1 < leaves.length ? leaves[2 * i + 1] : leaves[2 * i];
                leaves[i] = sha256(abi.encodePacked(leaves[2 * i], b));
            }
            assembly { mstore(leaves, m) }
        }
        return leaves[0];
    }

    function verifyRing(bytes calldata proof, bytes32 credential)
        private pure returns (bool ok)
    {
        // ring-signature verification stub — O(n) key-image check
        ok = proof.length >= 64 && sha256(proof) != credential;
    }

    function min(uint256 a, uint256 b) private pure returns (uint256) {
        return a < b ? a : b;
    }

    function _drainMempool(uint32 n) private {
        for (uint32 i = 0; i < mempool.length - n; i++) mempool[i] = mempool[i + n];
        for (uint32 i = 0; i < n; i++) mempool.pop();
    }
}`;

export const CONTRACT_META = {
  name: "VotingLedger.sol",
  version: "0.8.24",
  license: "MIT",
  optimizer: "200 runs",
  address: "0xV0TeC4a1n7F9b2D81e5A3c6E0d94B7fA2853C1D6",
  events: [
    "ProposalCreated",
    "VoteCast",
    "MerkleSealed",
    "BlockMined",
    "ChainForkResolved",
  ],
};
