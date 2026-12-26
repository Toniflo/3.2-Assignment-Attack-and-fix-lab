// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/// @title FixedBank - Fixes all 3 bugs from the facilitator's VulnerableBank.sol
contract FixedBank is ReentrancyGuard, Ownable {
    address public feeCollector;
    uint256 public collectedFees;
    mapping(address => uint256) public balances;

    event Deposited(address indexed user, uint256 amount);
    event Withdrawn(address indexed user, uint256 amount);
    event FeeCollectorUpdated(address indexed newCollector);
    event FeesCollected(address indexed collector, uint256 amount);

    error ZeroDeposit();
    error NothingToWithdraw();
    error ZeroAddress();
    error TransferFailed();

    constructor(address initialOwner) Ownable(initialOwner) {
        feeCollector = initialOwner;
    }

    function deposit() external payable {
        if (msg.value == 0) revert ZeroDeposit();
        uint256 fee = msg.value / 100; // 1% fee
        collectedFees += fee;
        balances[msg.sender] += msg.value - fee;
        emit Deposited(msg.sender, msg.value);
    }

    // FIX 1: Checks-Effects-Interactions + OpenZeppelin nonReentrant guard
    function withdraw() external nonReentrant {
        uint256 amount = balances[msg.sender];
        if (amount == 0) revert NothingToWithdraw();

        // Effect BEFORE external interaction
        balances[msg.sender] = 0;

        (bool ok, ) = msg.sender.call{value: amount}("");
        if (!ok) revert TransferFailed();

        emit Withdrawn(msg.sender, amount);
    }

    // FIX 2: Access control via onlyOwner (+ zero-address check)
    function setFeeCollector(address newCollector) external onlyOwner {
        if (newCollector == address(0)) revert ZeroAddress();
        feeCollector = newCollector;
        emit FeeCollectorUpdated(newCollector);
    }

    // FIX 3: Checked low-level call (+ nonReentrant)
    function collectFees() external nonReentrant {
        uint256 amount = collectedFees;
        collectedFees = 0;

        (bool ok, ) = feeCollector.call{value: amount}("");
        if (!ok) revert TransferFailed();

        emit FeesCollected(feeCollector, amount);
    }

    function bankBalance() external view returns (uint256) {
        return address(this).balance;
    }
}
