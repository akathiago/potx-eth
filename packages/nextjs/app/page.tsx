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

// ─── Stat card ───
function StatCard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div
      className="p-3 text-center"
      style={{
        background: "#111827",
        border: "2px solid #374151",
        borderRadius: 4,
        boxShadow: "inset -2px -2px 0 #0a0a14, inset 2px 2px 0 #4b5563",
      }}
    >
      <div className="rpg text-[6px] sm:text-[7px]" style={{ color: "#6b7280" }}>
        {label}
      </div>
      <div className="rpg text-sm sm:text-base mt-1" style={{ color }}>
        {value}
      </div>
    </div>
  );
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
      // Walk toward furnace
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

      // Throw coin
      setPhase("throwing");
      snd.coin();
      await new Promise(r => setTimeout(r, 900));
      snd.splash();

      // Bubbling
      setPhase("bubbling");
      const bubbleSfx = setInterval(() => snd.bubble(), 280);
      await new Promise(r => setTimeout(r, 1800));
      clearInterval(bubbleSfx);

      // Result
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
        value: BigInt("1000000000000000"),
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
  const disabled = phase !== "idle" || isPending || !address;

  const recentThrows = events
    ?.filter(e => e.args.player?.toLowerCase() === address?.toLowerCase())
    .slice(-5)
    .reverse();

  return (
    <>
      <style jsx global>{`
        @import url("https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap");
        .rpg {
          font-family: "Press Start 2P", monospace;
        }
      `}</style>

      <div className="flex flex-col items-center min-h-screen px-4 pb-8" style={{ background: "#0b0b1a" }}>
        {/* Title */}
        <h1
          className="rpg text-lg sm:text-2xl md:text-3xl mt-5 mb-1 text-center"
          style={{ color: "#fbbf24", textShadow: "3px 3px 0 #78350f, 0 0 20px rgba(251,191,36,0.25)" }}
        >
          CAULDRON OF FORTUNE
        </h1>
        <p className="rpg text-[7px] sm:text-[9px] mb-4" style={{ color: "#7c3aed" }}>
          Throw your coin into the furnace...
        </p>

        {/* Game Scene (canvas) */}
        <GameScene phase={phase} charX={charX} won={lastResult} payout={lastPayout} />

        {/* Action button */}
        <div className="mt-5 flex flex-col items-center gap-2">
          <button
            onClick={handleThrow}
            disabled={disabled}
            className="rpg text-[9px] sm:text-[11px] px-6 sm:px-10 py-3 rounded transition-all active:translate-y-0.5"
            style={{
              background: disabled
                ? "linear-gradient(180deg, #4b5563, #374151)"
                : "linear-gradient(180deg, #fbbf24, #d97706)",
              color: disabled ? "#6b7280" : "#78350f",
              border: `3px solid ${disabled ? "#4b5563" : "#b45309"}`,
              boxShadow: disabled ? "0 4px 0 #1f2937, inset 0 1px 0 #6b7280" : "0 4px 0 #78350f, inset 0 1px 0 #fde68a",
              cursor: disabled ? "not-allowed" : "pointer",
            }}
          >
            {isPending ? "CONFIRMING..." : phase !== "idle" ? "CASTING..." : "THROW COIN (0.001 ETH)"}
          </button>
          {!address && (
            <p className="rpg text-[7px]" style={{ color: "#ef4444" }}>
              Connect your wallet to play!
            </p>
          )}
        </div>

        {/* Pool bar */}
        <div className="mt-4 w-full max-w-3xl">
          <div
            className="p-3 mb-3 flex items-center gap-4 flex-wrap"
            style={{
              background: "#111827",
              border: "2px solid #374151",
              borderRadius: 4,
              boxShadow: "inset -2px -2px 0 #0a0a14, inset 2px 2px 0 #4b5563",
            }}
          >
            <span className="rpg text-[7px]" style={{ color: "#fbbf24" }}>
              POOL
            </span>
            <div
              style={{
                flex: 1,
                maxWidth: 200,
                height: 16,
                background: "#1f2937",
                borderRadius: 2,
                overflow: "hidden",
                border: "1px solid #374151",
              }}
            >
              <div
                style={{
                  height: "100%",
                  width: `${Math.min((poolEth / 0.5) * 100, 100)}%`,
                  background: "linear-gradient(90deg, #f59e0b, #fbbf24)",
                  transition: "width 0.5s",
                  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.3)",
                }}
              />
            </div>
            <span className="rpg text-[8px]" style={{ color: "#fde68a" }}>
              {poolEth.toFixed(4)} ETH
            </span>
            <span className="rpg text-[7px] ml-auto" style={{ color: "#6b7280" }}>
              W: {totalWins?.toString() ?? "0"} / G: {totalGames?.toString() ?? "0"}
            </span>
          </div>

          {/* Stat boxes */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <StatCard label="TOTAL GAMES" value={totalGames?.toString() ?? "0"} color="#a78bfa" />
            <StatCard label="GLOBAL WINS" value={totalWins?.toString() ?? "0"} color="#22c55e" />
            <StatCard label="YOUR GAMES" value={playerGames?.toString() ?? "0"} color="#a78bfa" />
            <StatCard label="YOUR WINS" value={playerWinCount?.toString() ?? "0"} color="#22c55e" />
          </div>
        </div>

        {/* Recent throws */}
        <div className="mt-3 w-full max-w-3xl mb-6">
          <div
            className="p-4"
            style={{
              background: "#111827",
              border: "2px solid #374151",
              borderRadius: 4,
              boxShadow: "inset -2px -2px 0 #0a0a14, inset 2px 2px 0 #4b5563",
            }}
          >
            <h3 className="rpg text-[8px] mb-3" style={{ color: "#fbbf24" }}>
              RECENT THROWS
            </h3>
            {recentThrows && recentThrows.length > 0 ? (
              <div className="space-y-2">
                {recentThrows.map((g, i) => (
                  <div
                    key={i}
                    className="flex justify-between rpg text-[7px]"
                    style={{ borderBottom: "1px solid #1f2937", paddingBottom: 4 }}
                  >
                    <span style={{ color: g.args.won ? "#22c55e" : "#ef4444" }}>{g.args.won ? "WIN!" : "MISS"}</span>
                    <span style={{ color: g.args.won ? "#22c55e" : "#ef4444" }}>
                      {g.args.won ? `+${formatEther(g.args.payout ?? 0n)} ETH` : "-0.001 ETH"}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="rpg text-[7px]" style={{ color: "#374151" }}>
                No throws yet...
              </p>
            )}
          </div>
        </div>

        <p className="rpg text-[6px]" style={{ color: "#374151" }}>
          10% chance | 10x payout | 3% fee | MVP randomness
        </p>
      </div>
    </>
  );
};

export default Home;
