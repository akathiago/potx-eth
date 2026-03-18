import { HardhatRuntimeEnvironment } from "hardhat/types";
import { DeployFunction } from "hardhat-deploy/types";
import { parseEther } from "ethers";

const deployCauldronGame: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const deployment = await deploy("CauldronGame", {
    from: deployer,
    args: [],
    log: true,
    autoMine: true,
  });

  // Fund the pool with some initial ETH for payouts
  const cauldronGame = await hre.ethers.getContractAt("CauldronGame", deployment.address);
  const fundTx = await cauldronGame.fundPool({ value: parseEther("0.1"), gasLimit: 100000 });
  await fundTx.wait();
  console.log("🔮 CauldronGame deployed and funded with 0.1 ETH at:", deployment.address);
};

export default deployCauldronGame;

deployCauldronGame.tags = ["CauldronGame"];
