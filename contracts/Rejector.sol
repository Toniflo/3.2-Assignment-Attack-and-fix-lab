// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Rejector - Helper contract that rejects incoming ETH transfers (for testing collectFees)
contract Rejector {
    receive() external payable {
        revert("Receiver rejected ETH");
    }
}
