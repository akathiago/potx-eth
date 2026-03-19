"use client";

import { useCallback, useRef, useState } from "react";
import type { NextPage } from "next";
import { formatEther } from "viem";
import { useAccount } from "wagmi";
import GameScene, { type GamePhase } from "~~/components/cauldron/GameScene";
import { useScaffoldEventHistory } from "~~/hooks/scaffold-eth/useScaffoldEventHistory";
import { useScaffoldReadContract } from "~~/hooks/scaffold-eth/useScaffoldReadContract";
import { useScaffoldWriteContract } from "~~/hooks/scaffold-eth/useScaffoldWriteContract";

// ─── Sound engine ───
function useGameSounds() {
  const ctxRef = useRef<AudioContext | null>(null);
  const getCtx = useCallback(() => {
    if (!ctxRef.current) ctxRef.current = new AudioContext();
    return ctxRef.current;
  }, []);

  const tone = useCallback(
    (freq: number, dur: number, type: OscillatorType = "square", vol = 0.1) => {
      const c = getCtx();
      const o = c.createOscillator();
      const g = c.createGain();
      o.connect(g);
      g.connect(c.destination);
      o.type = type;
      o.frequency.setValueAtTime(freq, c.currentTime);
      g.gain.setValueAtTime(vol, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      o.start();
      o.stop(c.currentTime + dur);
    },
    [getCtx],
  );

  return {
    walk: useCallback(() => tone(200, 0.1), [tone]),
    coin: useCallback(() => {
      const c = getCtx();
      const o = c.createOscillator();
      const g = c.createGain();
      o.connect(g);
      g.connect(c.destination);
      o.type = "sine";
      o.frequency.setValueAtTime(800, c.currentTime);
      o.frequency.exponentialRampToValueAtTime(1200, c.currentTime + 0.15);
      o.frequency.exponentialRampToValueAtTime(400, c.currentTime + 0.4);
      g.gain.setValueAtTime(0.15, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.5);
      o.start();
      o.stop(c.currentTime + 0.5);
    }, [getCtx]),
    bubble: useCallback(() => tone(150 + Math.random() * 200, 0.2, "sine", 0.06), [tone]),
    win: useCallback(() => {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.3, "square", 0.12), i * 120));
    }, [tone]),
    lose: useCallback(() => {
      const c = getCtx();
      const o = c.createOscillator();
      const g = c.createGain();
      o.connect(g);
      g.connect(c.destination);
      o.type = "sawtooth";
      o.frequency.setValueAtTime(300, c.currentTime);
      o.frequency.exponentialRampToValueAtTime(100, c.currentTime + 0.5);
      g.gain.setValueAtTime(0.1, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.6);
      o.start();
      o.stop(c.currentTime + 0.6);
    }, [getCtx]),
    splash: useCallback(() => {
      const c = getCtx();
      const buf = c.createBuffer(1, c.sampleRate * 0.3, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * 0.05));
      const s = c.createBufferSource();
      const g = c.createGain();
      s.buffer = buf;
      s.connect(g);
      g.connect(c.destination);
      g.gain.setValueAtTime(0.12, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.3);
      s.start();
    }, [getCtx]),
  };
}

// ─── Main page ───
const Home: NextPage = () => {
  const { address } = useAccount();
  const [phase, setPhase] = useState<GamePhase>("idle");
  const [charX, setCharX] = useState(15);
  const [lastResult, setLastResult] = useState<boolean | null>(null);
  const [lastPayout, setLastPayout] = useState("");
  const snd = useGameSounds();

  // Contract reads
  const { data: poolBalance } = useScaffoldReadContract({
    contractName: "CauldronGame",
    functionName: "getPoolBalance",
  });
  const { data: totalGames } = useScaffoldReadContract({
    contractName: "CauldronGame",
    functionName: "totalGamesPlayed",
  });
  const { data: totalWins } = useScaffoldReadContract({
    contractName: "CauldronGame",
    functionName: "totalWins",
  });
  const { data: playerGames } = useScaffoldReadContract({
    contractName: "CauldronGame",
    functionName: "playerGamesPlayed",
    args: [address],
  });
  const { data: playerWinCount } = useScaffoldReadContract({
    contractName: "CauldronGame",
    functionName: "playerWins",
    args: [address],
  });
  const { writeContractAsync, isPending } = useScaffoldWriteContract({
    contractName: "CauldronGame",
  });
  const { data: events } = useScaffoldEventHistory({
    contractName: "CauldronGame",
    eventName: "CoinThrown",
    fromBlock: 0n,
    watch: true,
  });

  // Animation sequence
  const runAnimation = useCallback(
    async (won: boolean, payout: bigint) => {
      setPhase("walking");
      const walkSfx = setInterval(() => snd.walk(), 220);
      const t0 = Date.now();
      await new Promise<void>(resolve => {
        const step = () => {
          const p = Math.min((Date.now() - t0) / 1400, 1);
          setCharX(15 + (42 - 15) * p);
          if (p < 1) requestAnimationFrame(step);
          else resolve();
        };
        requestAnimationFrame(step);
      });
      clearInterval(walkSfx);

      setPhase("throwing");
      snd.coin();
      await new Promise(r => setTimeout(r, 900));
      snd.splash();

      setPhase("bubbling");
      const bubbleSfx = setInterval(() => snd.bubble(), 280);
      await new Promise(r => setTimeout(r, 1800));
      clearInterval(bubbleSfx);

      setPhase("result");
      setLastResult(won);
      if (won) {
        setLastPayout(formatEther(payout));
        snd.win();
      } else {
        setLastPayout("");
        snd.lose();
      }

      await new Promise(r => setTimeout(r, 3500));
      setPhase("idle");
      setLastResult(null);
      setCharX(15);
    },
    [snd],
  );

  const handleThrow = useCallback(async () => {
    if (phase !== "idle" || isPending) return;
    try {
      await writeContractAsync({
        functionName: "throwCoin",
        value: BigInt("10000000000000000"),
      });
      await new Promise(r => setTimeout(r, 1000));
      const ev = events?.find(e => e.args.player?.toLowerCase() === address?.toLowerCase());
      await runAnimation(ev?.args.won ?? false, ev?.args.payout ?? 0n);
    } catch (err) {
      console.error("Tx failed:", err);
      setPhase("idle");
    }
  }, [phase, isPending, writeContractAsync, events, address, runAnimation]);

  const poolEth = poolBalance ? parseFloat(formatEther(poolBalance)) : 0;
  const poolPercent = Math.min((poolEth / 1) * 100, 100);
  const isGatheringNear = poolPercent >= 80;
  const disabled = phase !== "idle" || isPending || !address;

  const recentThrows = events
    ?.filter(e => e.args.player?.toLowerCase() === address?.toLowerCase())
    .slice(-5)
    .reverse();

  return (
    <div className="flex flex-col min-h-screen" style={{ background: "#0b0b1a" }}>
      {/* Title */}
      <div className="text-center mt-4 mb-2 px-4">
        <h1
          className="text-base sm:text-xl md:text-2xl"
          style={{
            color: "#fbbf24",
            textShadow: "3px 3px 0 #78350f, 0 0 20px rgba(251,191,36,0.25)",
          }}
        >
          CAULDRON OF FORTUNE
        </h1>
        <p className="text-[7px] sm:text-[8px] mt-1" style={{ color: "#7c3aed" }}>
          Offer your coin to the cauldron... will you be blessed?
        </p>
      </div>

      {/* Main content: Game + Rules side by side */}
      <div className="flex flex-col lg:flex-row gap-4 px-4 pb-8 max-w-7xl mx-auto w-full flex-1">
        {/* LEFT: Game area */}
        <div className="flex-1 flex flex-col items-center">
          {/* Canvas */}
          <GameScene phase={phase} charX={charX} won={lastResult} payout={lastPayout} />

          {/* Action button */}
          <div className="mt-4 flex flex-col items-center gap-2">
            <button
              onClick={handleThrow}
              disabled={disabled}
              className="rpg-btn text-[8px] sm:text-[10px] px-6 sm:px-10 py-3"
            >
              {isPending ? "CONFIRMING..." : phase !== "idle" ? "CASTING..." : "OFFER COIN (0.01 ETH)"}
            </button>
            {!address && (
              <p className="text-[7px]" style={{ color: "#ef4444" }}>
                Connect your wallet to play
              </p>
            )}
          </div>

          {/* Pool bar */}
          <div className={`mt-4 w-full max-w-3xl rpg-panel p-3 ${isGatheringNear ? "rpg-glow" : ""}`}>
            <div className="flex items-center gap-3 mb-2">
              <span className="text-[7px]" style={{ color: "#fbbf24" }}>
                CAULDRON POOL
              </span>
              <span className="text-[8px] ml-auto" style={{ color: "#fde68a" }}>
                {poolEth.toFixed(4)} / 1.0 ETH
              </span>
            </div>
            <div className="rpg-bar-track">
              <div className="rpg-bar-fill" style={{ width: `${poolPercent}%` }} />
            </div>
            {isGatheringNear && (
              <p className="text-[6px] mt-2 text-center rpg-pulse" style={{ color: "#f59e0b" }}>
                The Gathering approaches...
              </p>
            )}
          </div>

          {/* Stats */}
          <div className="mt-3 w-full max-w-3xl grid grid-cols-2 md:grid-cols-4 gap-2">
            <div className="rpg-stat">
              <div className="text-[6px]" style={{ color: "#6b7280" }}>
                TOTAL GAMES
              </div>
              <div className="text-[10px] mt-1" style={{ color: "#a78bfa" }}>
                {totalGames?.toString() ?? "0"}
              </div>
            </div>
            <div className="rpg-stat">
              <div className="text-[6px]" style={{ color: "#6b7280" }}>
                GLOBAL WINS
              </div>
              <div className="text-[10px] mt-1" style={{ color: "#22c55e" }}>
                {totalWins?.toString() ?? "0"}
              </div>
            </div>
            <div className="rpg-stat">
              <div className="text-[6px]" style={{ color: "#6b7280" }}>
                YOUR GAMES
              </div>
              <div className="text-[10px] mt-1" style={{ color: "#a78bfa" }}>
                {playerGames?.toString() ?? "0"}
              </div>
            </div>
            <div className="rpg-stat">
              <div className="text-[6px]" style={{ color: "#6b7280" }}>
                YOUR WINS
              </div>
              <div className="text-[10px] mt-1" style={{ color: "#22c55e" }}>
                {playerWinCount?.toString() ?? "0"}
              </div>
            </div>
          </div>

          {/* Recent throws */}
          <div className="mt-3 w-full max-w-3xl rpg-panel p-4">
            <h3 className="text-[8px] mb-3" style={{ color: "#fbbf24" }}>
              RECENT OFFERINGS
            </h3>
            {recentThrows && recentThrows.length > 0 ? (
              <div className="space-y-2">
                {recentThrows.map((g, i) => (
                  <div
                    key={i}
                    className="flex justify-between text-[7px]"
                    style={{ borderBottom: "1px solid #1f2937", paddingBottom: 4 }}
                  >
                    <span style={{ color: g.args.won ? "#22c55e" : "#ef4444" }}>
                      {g.args.won ? "BLESSED!" : "NOT CHOSEN"}
                    </span>
                    <span style={{ color: g.args.won ? "#22c55e" : "#ef4444" }}>
                      {g.args.won ? `+${formatEther(g.args.payout ?? 0n)} ETH` : "-0.01 ETH"}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[7px]" style={{ color: "#374151" }}>
                No offerings yet...
              </p>
            )}
          </div>
        </div>

        {/* RIGHT: Rules panel */}
        <div className="lg:w-80 xl:w-96 shrink-0">
          <div className="rpg-panel-gold p-4 lg:sticky lg:top-16">
            {/* Title banner */}
            <div className="rpg-banner mb-4">
              <h2 className="text-[9px] sm:text-[10px]" style={{ color: "#e9d5ff" }}>
                SCROLL OF RULES
              </h2>
            </div>

            {/* The Offering */}
            <div className="mb-4">
              <h3 className="text-[8px] mb-2" style={{ color: "#fbbf24" }}>
                THE OFFERING
              </h3>
              <hr className="rpg-divider" />
              <div className="space-y-2 text-[6px] sm:text-[7px]" style={{ color: "#a89880", lineHeight: "1.8" }}>
                <p>
                  Offer <span style={{ color: "#fbbf24" }}>0.01 ETH</span> to the Cauldron.
                </p>
                <p>The flames judge your fate:</p>
                <div className="rpg-stat mt-2 mb-2">
                  <p style={{ color: "#22c55e" }}>
                    10% chance — <span style={{ color: "#fbbf24" }}>10x BLESSING</span>
                  </p>
                  <p className="mt-1" style={{ color: "#ef4444" }}>
                    90% chance — coin consumed
                  </p>
                </div>
                <p>
                  A <span style={{ color: "#a78bfa" }}>3% offering fee</span> sustains the Chainlink oracle that reads
                  your fate.
                </p>
              </div>
            </div>

            {/* The Gathering */}
            <div className="mb-4">
              <h3 className="text-[8px] mb-2" style={{ color: "#7c3aed" }}>
                THE GATHERING
              </h3>
              <hr className="rpg-divider" />
              <div className="space-y-2 text-[6px] sm:text-[7px]" style={{ color: "#a89880", lineHeight: "1.8" }}>
                <p>
                  When the Cauldron pool reaches <span style={{ color: "#fbbf24" }}>1 ETH</span>, a sacred event begins.
                </p>
                <div className="rpg-stat mt-2 mb-2">
                  <p style={{ color: "#e9d5ff" }}>A 1-hour ritual window opens</p>
                  <p className="mt-1" style={{ color: "#fde68a" }}>
                    Every offering = 1 entry
                  </p>
                  <p className="mt-1" style={{ color: "#22c55e" }}>
                    1 seeker wins 0.5 ETH
                  </p>
                </div>
                <p>More offerings during The Gathering = more chances to be chosen.</p>
              </div>
            </div>

            {/* How it works */}
            <div className="mb-4">
              <h3 className="text-[8px] mb-2" style={{ color: "#f59e0b" }}>
                THE CYCLE
              </h3>
              <hr className="rpg-divider" />
              <div className="text-[6px] sm:text-[7px]" style={{ color: "#a89880", lineHeight: "1.8" }}>
                <div className="flex gap-2 mb-1">
                  <span style={{ color: "#fbbf24" }}>1.</span>
                  <span>Seekers offer coins</span>
                </div>
                <div className="flex gap-2 mb-1">
                  <span style={{ color: "#fbbf24" }}>2.</span>
                  <span>10% are blessed with 10x</span>
                </div>
                <div className="flex gap-2 mb-1">
                  <span style={{ color: "#fbbf24" }}>3.</span>
                  <span>Pool grows from the rest</span>
                </div>
                <div className="flex gap-2 mb-1">
                  <span style={{ color: "#fbbf24" }}>4.</span>
                  <span>At 1 ETH — The Gathering</span>
                </div>
                <div className="flex gap-2">
                  <span style={{ color: "#fbbf24" }}>5.</span>
                  <span>1 chosen seeker wins 0.5 ETH</span>
                </div>
              </div>
            </div>

            {/* Lore flavor */}
            <div className="rpg-banner mt-4">
              <p className="text-[6px] italic" style={{ color: "#c4b5fd" }}>
                &quot;The Cauldron does not forget those who offer with faith.&quot;
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Home;
