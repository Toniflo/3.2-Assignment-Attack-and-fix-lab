const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Assignment 3.2 – Attack-and-Fix Lab", function () {
  describe("BEFORE FIX (VulnerableBank)", function () {
    it("1. reentrancy attack drains VulnerableBank (leaves only 0.06 ETH fees)", async function () {
      const [owner, victim, attackerUser] = await ethers.getSigners();
      const Bank = await ethers.getContractFactory("VulnerableBank");
      const bank = await Bank.connect(owner).deploy();
      await bank.waitForDeployment();

      await bank.connect(victim).deposit({ value: ethers.parseEther("5") });

      const Attacker = await ethers.getContractFactory("Attacker");
      const attacker = await Attacker.connect(attackerUser).deploy(await bank.getAddress());
      await attacker.waitForDeployment();

      await attacker.connect(attackerUser).attack({ value: ethers.parseEther("1") });

      const bankLeft = await ethers.provider.getBalance(await bank.getAddress());
      const attackerBal = await ethers.provider.getBalance(await attacker.getAddress());
      expect(bankLeft).to.be.lt(ethers.parseEther("1"));
      expect(attackerBal).to.be.gt(ethers.parseEther("5"));
      expect(await attacker.reentryCount()).to.be.gt(0n);
    });

    it("2. allows ANY stranger to call setFeeCollector (missing access control)", async function () {
      const [owner, stranger] = await ethers.getSigners();
      const Bank = await ethers.getContractFactory("VulnerableBank");
      const bank = await Bank.connect(owner).deploy();

      await bank.connect(stranger).setFeeCollector(stranger.address);
      expect(await bank.feeCollector()).to.equal(stranger.address);
    });

    it("3. silently zeroes collectedFees when collectFees() call fails (unchecked call)", async function () {
      const [owner, victim] = await ethers.getSigners();
      const Bank = await ethers.getContractFactory("VulnerableBank");
      const bank = await Bank.connect(owner).deploy();
      await bank.connect(victim).deposit({ value: ethers.parseEther("1") });

      const Rejector = await ethers.getContractFactory("Rejector");
      const rejector = await Rejector.deploy();

      await bank.setFeeCollector(await rejector.getAddress());
      await bank.collectFees();

      // Fee counter was silently wiped to 0 even though the ETH never transferred!
      expect(await bank.collectedFees()).to.equal(0n);
      expect(await ethers.provider.getBalance(await bank.getAddress())).to.equal(ethers.parseEther("1"));
    });
  });

  describe("AFTER FIX (FixedBank)", function () {
    async function deployFixed() {
      const [owner, victim, stranger] = await ethers.getSigners();
      const Bank = await ethers.getContractFactory("FixedBank");
      const bank = await Bank.deploy(owner.address);
      await bank.waitForDeployment();
      await bank.connect(victim).deposit({ value: ethers.parseEther("5") });
      return { bank, owner, victim, stranger };
    }

    it("4. blocks reentrancy attack and keeps all victim funds safe", async function () {
      const { bank, stranger } = await deployFixed();
      const Attacker = await ethers.getContractFactory("Attacker");
      const attacker = await Attacker.connect(stranger).deploy(await bank.getAddress());

      await expect(
        attacker.connect(stranger).attack({ value: ethers.parseEther("1") })
      ).to.be.reverted;

      expect(await bank.bankBalance()).to.equal(ethers.parseEther("5"));
    });

    it("5. allows legitimate user withdraw() normally", async function () {
      const { bank, victim } = await deployFixed();
      const expected = ethers.parseEther("4.95"); // 5 ETH - 1% fee
      await expect(bank.connect(victim).withdraw())
        .to.emit(bank, "Withdrawn")
        .withArgs(victim.address, expected);
      expect(await bank.balances(victim.address)).to.equal(0n);
    });

    it("6. blocks non-owner from calling setFeeCollector (access control fix)", async function () {
      const { bank, stranger } = await deployFixed();
      await expect(bank.connect(stranger).setFeeCollector(stranger.address))
        .to.be.revertedWithCustomError(bank, "OwnableUnauthorizedAccount")
        .withArgs(stranger.address);
    });

    it("7. reverts collectFees() with TransferFailed and preserves collectedFees", async function () {
      const { bank, owner } = await deployFixed();
      const Rejector = await ethers.getContractFactory("Rejector");
      const rejector = await Rejector.deploy();

      await bank.connect(owner).setFeeCollector(await rejector.getAddress());
      await expect(bank.collectFees()).to.be.revertedWithCustomError(bank, "TransferFailed");
      expect(await bank.collectedFees()).to.equal(ethers.parseEther("0.05"));
    });

    it("8. allows owner to set a valid feeCollector and collectFees() succeeds", async function () {
      const { bank, owner, stranger } = await deployFixed();
      await expect(bank.connect(owner).setFeeCollector(stranger.address))
        .to.emit(bank, "FeeCollectorUpdated")
        .withArgs(stranger.address);
      await expect(bank.collectFees())
        .to.emit(bank, "FeesCollected")
        .withArgs(stranger.address, ethers.parseEther("0.05"));
      expect(await bank.collectedFees()).to.equal(0n);
    });
  });
});
