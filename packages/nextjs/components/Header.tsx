"use client";

import React, { useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { hardhat } from "viem/chains";
import { Bars3Icon, BugAntIcon } from "@heroicons/react/24/outline";
import { FaucetButton, RainbowKitCustomConnectButton } from "~~/components/scaffold-eth";
import { useOutsideClick, useTargetNetwork } from "~~/hooks/scaffold-eth";

type HeaderMenuLink = {
  label: string;
  href: string;
  icon?: React.ReactNode;
};

export const menuLinks: HeaderMenuLink[] = [
  {
    label: "Home",
    href: "/",
  },
  {
    label: "Debug",
    href: "/debug",
    icon: <BugAntIcon className="h-4 w-4" />,
  },
];

export const HeaderMenuLinks = () => {
  const pathname = usePathname();

  return (
    <>
      {menuLinks.map(({ label, href, icon }) => {
        const isActive = pathname === href;
        return (
          <li key={href}>
            <Link
              href={href}
              passHref
              className="px-3 py-1.5 text-[8px] rounded transition-colors grid grid-flow-col gap-2"
              style={{
                color: isActive ? "#fbbf24" : "#8b7355",
                background: isActive ? "rgba(251, 191, 36, 0.1)" : "transparent",
              }}
            >
              {icon}
              <span>{label}</span>
            </Link>
          </li>
        );
      })}
    </>
  );
};

export const Header = () => {
  const { targetNetwork } = useTargetNetwork();
  const isLocalNetwork = targetNetwork.id === hardhat.id;

  const burgerMenuRef = useRef<HTMLDetailsElement>(null);
  useOutsideClick(burgerMenuRef, () => {
    burgerMenuRef?.current?.removeAttribute("open");
  });

  return (
    <div
      className="sticky top-0 z-20 flex items-center justify-between px-4 py-2"
      style={{
        background: "linear-gradient(180deg, #1a1a2e 0%, #0b0b1a 100%)",
        borderBottom: "2px solid #5c4a3a",
        boxShadow: "0 4px 12px rgba(0, 0, 0, 0.5)",
      }}
    >
      {/* Left: Logo + Nav */}
      <div className="flex items-center gap-4">
        <details className="dropdown lg:hidden" ref={burgerMenuRef}>
          <summary className="btn btn-ghost btn-sm hover:bg-transparent p-1">
            <Bars3Icon className="h-5 w-5" style={{ color: "#8b7355" }} />
          </summary>
          <ul
            className="menu menu-compact dropdown-content mt-3 p-2 shadow-sm rounded-box w-52 rpg-panel"
            onClick={() => burgerMenuRef?.current?.removeAttribute("open")}
          >
            <HeaderMenuLinks />
          </ul>
        </details>

        <Link href="/" passHref className="flex items-center gap-2">
          <span
            className="text-sm sm:text-base"
            style={{
              color: "#fbbf24",
              textShadow: "2px 2px 0 #78350f, 0 0 12px rgba(251,191,36,0.3)",
            }}
          >
            PotX
          </span>
        </Link>

        <ul className="hidden lg:flex items-center gap-1">
          <HeaderMenuLinks />
        </ul>
      </div>

      {/* Right: Wallet */}
      <div className="flex items-center gap-2">
        <RainbowKitCustomConnectButton />
        {isLocalNetwork && <FaucetButton />}
      </div>
    </div>
  );
};
