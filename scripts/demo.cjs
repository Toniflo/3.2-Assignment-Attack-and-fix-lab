const hre = require("hardhat");

async function main() {
  const [owner, victim, attackerUser] = await hre.ethers.getSigners();

  console.log("=== BEFORE FIX: VulnerableBank ===");
  const VulnBank = await hre.ethers.getContractFactory("VulnerableBank");
  const vulnBank = await VulnBank.connect(owner).deploy();
  await (await vulnBank.connect(victim).deposit({ value: hre.ethers.parseEther("5") })).wait();
  console.log(
    "Victim deposited 5.0 ETH | Bank balance:",
    hre.ethers.formatEther(await hre.ethers.provider.getBalance(await vulnBank.getAddress())),
    "ETH"
  );

  const Attacker = await hre.ethers.getContractFactory("Attacker");
  const attacker1 = await Attacker.connect(attackerUser).deploy(await vulnBank.getAddress());
  await (await attacker1.connect(attackerUser).attack({ value: hre.ethers.parseEther("1") })).wait();
  console.log("After reentrancy attack:");
  console.log("  reentryCount:          ", (await attacker1.reentryCount()).toString());
  console.log(
    "  VulnerableBank balance:",
    hre.ethers.formatEther(await hre.ethers.provider.getBalance(await vulnBank.getAddress())),
    "ETH (DRAINED!)"
  );
  console.log(
    "  Attacker balance:      ",
    hre.ethers.formatEther(await hre.ethers.provider.getBalance(await attacker1.getAddress())),
    "ETH"
  );

  console.log("\n=== AFTER FIX: FixedBank ===");
  const FixedBank = await hre.ethers.getContractFactory("FixedBank");
  const fixedBank = await FixedBank.deploy(owner.address);
  await (await fixedBank.connect(victim).deposit({ value: hre.ethers.parseEther("5") })).wait();
  console.log(
    "Victim deposited 5.0 ETH | Bank balance:",
    hre.ethers.formatEther(await fixedBank.bankBalance()),
    "ETH"
  );

  const attacker2 = await Attacker.connect(attackerUser).deploy(await fixedBank.getAddress());
  try {
    await attacker2.connect(attackerUser).attack({ value: hre.ethers.parseEther("1") });
  } catch (e) {
    console.log("Reentrancy attack result: REVERTED ->", e.shortMessage || e.message);
  }
  console.log("  FixedBank balance:     ", hre.ethers.formatEther(await fixedBank.bankBalance()), "ETH (SAFE!)");
  console.log(
    "  Attacker balance:      ",
    hre.ethers.formatEther(await hre.ethers.provider.getBalance(await attacker2.getAddress())),
    "ETH"
  );
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
