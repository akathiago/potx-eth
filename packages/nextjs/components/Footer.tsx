import React from "react";
import Link from "next/link";
import { useFetchNativeCurrencyPrice } from "@scaffold-ui/hooks";
import { hardhat } from "viem/chains";
import { CurrencyDollarIcon, MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { Faucet } from "~~/components/scaffold-eth";
import { useTargetNetwork } from "~~/hooks/scaffold-eth/useTargetNetwork";

export const Footer = () => {
  const { targetNetwork } = useTargetNetwork();
  const isLocalNetwork = targetNetwork.id === hardhat.id;
  const { price: nativeCurrencyPrice } = useFetchNativeCurrencyPrice();

  return (
    <div className="min-h-0 py-3 px-4 mb-11 lg:mb-0">
      <div className="fixed flex justify-between items-center w-full z-10 p-4 bottom-0 left-0 pointer-events-none">
        <div className="flex flex-col md:flex-row gap-2 pointer-events-auto">
          {nativeCurrencyPrice > 0 && (
            <div
              className="rpg-stat flex items-center gap-1 text-[7px]"
              style={{ color: "#fbbf24", padding: "4px 8px" }}
            >
              <CurrencyDollarIcon className="h-3 w-3" />
              <span>{nativeCurrencyPrice.toFixed(2)}</span>
            </div>
          )}
          {isLocalNetwork && (
            <>
              <Faucet />
              <Link
                href="/blockexplorer"
                passHref
                className="rpg-stat flex items-center gap-1 text-[7px]"
                style={{ color: "#8b7355", padding: "4px 8px" }}
              >
                <MagnifyingGlassIcon className="h-3 w-3" />
                <span>Explorer</span>
              </Link>
            </>
          )}
        </div>
      </div>
      <div className="w-full text-center">
        <p className="text-[6px]" style={{ color: "#3a3050" }}>
          PotX - The Cauldron Awaits
        </p>
      </div>
    </div>
  );
};
