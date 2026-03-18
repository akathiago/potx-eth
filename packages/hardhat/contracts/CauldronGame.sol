//SPDX-License-Identifier: MIT
pragma solidity >=0.8.0 <0.9.0;

/**
 * @title CauldronGame
 * @notice A pixel RPG cauldron betting game - throw ETH in, 10% chance of 10x!
 * @dev Uses block.prevrandao for MVP randomness (NOT production safe - integrate Chainlink VRF later)
 */
contract CauldronGame {
    address public owner;
    uint256 public constant BET_AMOUNT = 0.001 ether;
    uint256 public constant WIN_MULTIPLIER = 10;
    uint256 public constant FEE_PERCENT = 3;
    uint256 public constant WIN_CHANCE = 10; // 10% chance

    uint256 public totalGamesPlayed;
    uint256 public totalWins;
    uint256 public totalFeesCollected;

    struct GameResult {
        address player;
        uint256 amount;
        bool won;
        uint256 payout;
        uint256 timestamp;
    }

    GameResult[] public gameHistory;
    mapping(address => uint256) public playerGamesPlayed;
    mapping(address => uint256) public playerWins;

    event CoinThrown(address indexed player, uint256 amount, bool won, uint256 payout);
    event FeeWithdrawn(address indexed owner, uint256 amount);
    event PoolFunded(address indexed funder, uint256 amount);

    modifier onlyOwner() {
        require(msg.sender == owner, "Not the owner");
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    /**
     * @notice Throw a coin into the cauldron! Fixed bet of 0.001 ETH.
     * @dev 10% chance to win 10x minus 3% fee
     */
    function throwCoin() external payable {
        require(msg.value == BET_AMOUNT, "Must send exactly 0.001 ETH");

        uint256 random = uint256(
            keccak256(abi.encodePacked(block.prevrandao, block.timestamp, msg.sender, totalGamesPlayed))
        ) % 100;

        bool won = random < WIN_CHANCE;
        uint256 payout = 0;

        if (won) {
            uint256 grossPayout = BET_AMOUNT * WIN_MULTIPLIER;
            uint256 fee = (grossPayout * FEE_PERCENT) / 100;
            payout = grossPayout - fee;
            totalFeesCollected += fee;

            require(address(this).balance >= payout, "Pool insufficient");

            (bool success, ) = payable(msg.sender).call{ value: payout }("");
            require(success, "Payout failed");

            totalWins += 1;
            playerWins[msg.sender] += 1;
        }

        totalGamesPlayed += 1;
        playerGamesPlayed[msg.sender] += 1;

        gameHistory.push(
            GameResult({ player: msg.sender, amount: BET_AMOUNT, won: won, payout: payout, timestamp: block.timestamp })
        );

        emit CoinThrown(msg.sender, BET_AMOUNT, won, payout);
    }

    /**
     * @notice Owner can withdraw accumulated fees
     */
    function withdrawFees(uint256 _amount) external onlyOwner {
        require(_amount <= totalFeesCollected, "Exceeds collected fees");
        totalFeesCollected -= _amount;

        (bool success, ) = payable(owner).call{ value: _amount }("");
        require(success, "Withdrawal failed");

        emit FeeWithdrawn(owner, _amount);
    }

    /**
     * @notice Get the current pool balance
     */
    function getPoolBalance() external view returns (uint256) {
        return address(this).balance;
    }

    /**
     * @notice Get recent game history
     */
    function getRecentGames(uint256 _count) external view returns (GameResult[] memory) {
        uint256 len = gameHistory.length;
        uint256 count = _count > len ? len : _count;
        GameResult[] memory recent = new GameResult[](count);

        for (uint256 i = 0; i < count; i++) {
            recent[i] = gameHistory[len - count + i];
        }

        return recent;
    }

    /**
     * @notice Fund the prize pool
     */
    function fundPool() external payable {
        require(msg.value > 0, "Must send ETH");
        emit PoolFunded(msg.sender, msg.value);
    }

    receive() external payable {}
}
