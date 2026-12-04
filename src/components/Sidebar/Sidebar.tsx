"use client";

import { useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { ChatSessionList } from "./ChatSessionList";
import type { UserProfile } from "@/types";
import { encodeHandle } from "@/lib/encode-handle";

interface Props {
  user?: UserProfile | null;
  onClose?: () => void;
  unreadNotificationCount?: number;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  /** 未ログインの画面で見せるとき。どこを押しても遷移せず、これを呼ぶ（ログインを促す） */
  onGuestAction?: () => void;
}

// Misskey-style navigation item component - Enhanced with micro-interactions
function NavItem({
  icon,
  label,
  isActive,
  onClick,
  indicator,
  isCollapsed,
}: {
  icon: React.ReactNode;
  label: string;
  isActive?: boolean;
  onClick: () => void;
  indicator?: boolean;
  isCollapsed?: boolean;
}) {
  return (
    <div className={isCollapsed ? "" : "px-[17px]"}>
      <button
        onClick={onClick}
        className={`
          group relative w-full
          flex items-center
          transition-colors duration-150 ease-smooth
          focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-base-200
          ${isCollapsed ? "justify-center px-0 py-4" : "h-10 rounded-full gap-2 pl-[13px] pr-[13px]"}
          ${isActive
            ? "bg-primary/10 text-primary"
            : "text-base-content/70 hover:bg-primary/10 hover:text-primary"
          }
        `}
        aria-current={isActive ? "page" : undefined}
        title={isCollapsed ? label : undefined}
      >
        <span className={`${isCollapsed ? "w-[18px]" : "w-8"} h-[18px] flex items-center justify-center`}>{icon}</span>
        {!isCollapsed && (
          <>
            <span className="text-[0.9em] flex-1 text-left">{label}</span>
            {indicator && (
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-error opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-error"></span>
              </span>
            )}
          </>
        )}
        {isCollapsed && indicator && (
          <span className="absolute top-1.5 left-6 flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-error opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-error"></span>
          </span>
        )}
      </button>
    </div>
  );
}

export function Sidebar({ user, onClose, unreadNotificationCount = 0, isCollapsed = false, onToggleCollapse, onGuestAction }: Props) {
  const nextRouter = useRouter();
  const router = { push: (path: string) => (onGuestAction ? onGuestAction() : nextRouter.push(path)) };
  const pathname = usePathname();
  const [searchQuery, setSearchQuery] = useState("");

  const handleNewChat = async () => {
    router.push("/main");
    onClose?.();
  };

  const isTimelineActive = pathname === "/main/timeline";

  return (
    <div className="h-full flex flex-col">
      {/* Header - Instance icon & Toggle button */}
      <div className={`sticky top-0 z-10 flex items-center ${isCollapsed ? "py-5 justify-center px-2" : "h-20 justify-between px-6"}`}>
        <Link
          href="/main/about"
          onClick={(e) => {
            if (onGuestAction) {
              e.preventDefault();
              onGuestAction();
            }
            onClose?.();
          }}
          className={`flex items-center transition-opacity duration-150 hover:opacity-80 ${!isCollapsed ? "ml-1" : ""}`}
        >
          <img
            src="/app-icon.png"
            alt="やみっくす"
            width={isCollapsed ? 30 : 38}
            height={isCollapsed ? 30 : 38}
            className="rounded-lg"
          />
        </Link>

        {/* Toggle button for desktop */}
        {onToggleCollapse && !isCollapsed && (
          <button
            onClick={onToggleCollapse}
            className="h-8 w-8 rounded-lg flex items-center justify-center text-base-content/60 hover:bg-base-content/5 hover:text-primary transition-colors duration-150 shrink-0 mr-1"
            title="サイドバーを折りたたむ"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-5 h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
            </svg>
          </button>
        )}
      </div>

      {/* Toggle button for collapsed state */}
      {onToggleCollapse && isCollapsed && (
        <div className="px-2 mb-2">
          <button
            onClick={onToggleCollapse}
            className="w-full h-8 rounded-lg flex items-center justify-center text-base-content/60 hover:bg-base-content/5 hover:text-primary transition-colors duration-150"
            title="サイドバーを展開"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-5 h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 5l7 7-7 7M5 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      )}

      {/* Navigation Items - Fixed */}
      <nav className="shrink-0">
        <NavItem
          icon={
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-full h-full"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z"
              />
            </svg>
          }
          label="タイムライン"
          isActive={isTimelineActive}
          isCollapsed={isCollapsed}
          onClick={() => {
            router.push("/main/timeline");
            onClose?.();
          }}
        />

        <NavItem
          icon={
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-full h-full"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.75A6.75 6.75 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0"
              />
            </svg>
          }
          label="通知"
          isActive={pathname === "/main/notifications"}
          isCollapsed={isCollapsed}
          indicator={unreadNotificationCount > 0}
          onClick={() => {
            router.push("/main/notifications");
            onClose?.();
          }}
        />

        <NavItem
          icon={
            <span className="text-lg font-bold">#</span>
          }
          label="見つける"
          isActive={pathname === "/main/explore"}
          isCollapsed={isCollapsed}
          onClick={() => {
            router.push("/main/explore");
            onClose?.();
          }}
        />

        <NavItem
          icon={
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-full h-full"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.182 15.182a4.5 4.5 0 0 1-6.364 0M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9.75 9.75c0 .414-.168.75-.375.75S9 10.164 9 9.75 9.168 9 9.375 9s.375.336.375.75Zm-.375 0h.008v.015h-.008V9.75Zm5.625 0c0 .414-.168.75-.375.75s-.375-.336-.375-.75.168-.75.375-.75.375.336.375.75Zm-.375 0h.008v.015h-.008V9.75Z"
              />
            </svg>
          }
          label="プロンプト"
          isActive={pathname === "/main/prompts"}
          isCollapsed={isCollapsed}
          onClick={() => {
            router.push("/main/prompts");
            onClose?.();
          }}
        />

        <NavItem
          icon={
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-full h-full"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
              />
            </svg>
          }
          label="設定"
          isActive={pathname === "/main/settings"}
          isCollapsed={isCollapsed}
          onClick={() => {
            router.push("/main/settings");
            onClose?.();
          }}
        />
      </nav>

      {!isCollapsed && (
        <>
          {/* Divider */}
          <div className="mx-4 my-4 border-t border-base-content/10 shrink-0" />

          {/* Search input */}
          <div className="px-5 pb-2 shrink-0">
            <div className="relative group">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-base-content/40 transition-all duration-150 group-focus-within:text-primary"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="検索..."
                className="input input-sm w-full pl-9 pr-8 bg-base-200/50 border-none focus:bg-base-200 transition-all duration-150 ease-smooth"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 btn btn-ghost btn-xs btn-circle hover:bg-error/10 hover:text-error transition-all duration-150"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-3 w-3"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              )}
            </div>
          </div>

          {/* Chat Session List - Scrollable (includes bookmarks) */}
          <div className="flex-1 overflow-y-auto min-h-0 px-3">
            {!onGuestAction && <ChatSessionList onSessionSelect={onClose} searchQuery={searchQuery} />}
          </div>

          {/* Bottom Section */}
          <div className="mt-auto pt-5 border-t border-base-content/10">
            {/* Post Button */}
            <div className="px-[19px]">
              <button
                onClick={handleNewChat}
                className="
                  w-full h-10 rounded-full pl-[11px] pr-4
                  bg-linear-to-r from-primary to-secondary
                  text-primary-content text-sm font-medium
                  flex items-center gap-2
                  hover:brightness-110
                  transition-all duration-150 ease-smooth
                  group
                "
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-8 h-[18px]"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                  />
                </svg>
                <span>新しい相談</span>
              </button>
            </div>

            {/* 未ログインでは、アカウントの位置にログインを置く */}
            {onGuestAction && (
              <button
                onClick={onGuestAction}
                className="
                  group flex items-center w-full
                  py-5 pl-[30px] pr-4
                  text-left
                  hover:bg-base-content/5
                  transition-colors duration-150 ease-smooth
                "
              >
                <div className="shrink-0 w-8 h-8 rounded-full bg-base-content/10 flex items-center justify-center text-base-content/60">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-[18px] h-[18px]">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15M12 9l-3 3m0 0 3 3m-3-3h12.75" />
                  </svg>
                </div>
                <span className="ml-2 text-sm text-base-content transition-colors duration-150 group-hover:text-primary">
                  ログイン
                </span>
              </button>
            )}

            {/* Account Section */}
            {user && (
              <button
                onClick={() => {
                  router.push(`/main/user/${encodeHandle(user.handle)}`);
                  onClose?.();
                }}
                className="
                  group flex items-center w-full
                  py-5 pl-[30px] pr-4
                  text-left
                  hover:bg-base-content/5
                  transition-colors duration-150 ease-smooth
                "
              >
                {/* Avatar */}
                <div className="shrink-0">
                  {user.avatarUrl ? (
                    <Image
                      src={user.avatarUrl}
                      alt={user.displayName || user.account}
                      width={32}
                      height={32}
                      className="rounded-full"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-linear-to-br from-primary to-secondary flex items-center justify-center text-primary-content text-sm font-bold">
                      {(user.displayName || user.account).charAt(0).toUpperCase()}
                    </div>
                  )}
                </div>
                {/* User info */}
                <div className="flex-1 min-w-0 ml-2 truncate">
                  <span className="text-sm text-base-content transition-colors duration-150 group-hover:text-primary">
                    @{user.account}@{user.hostName}
                  </span>
                </div>
              </button>
            )}
          </div>
        </>
      )}

      {/* Collapsed state: New chat button at bottom */}
      {isCollapsed && (
        <div className="mt-auto pt-3 pb-3">
          <div className="mb-2">
            <button
              onClick={handleNewChat}
              className="
                w-[52px] h-[52px] rounded-full mx-auto
                bg-linear-to-r from-primary to-secondary
                text-primary-content
                flex items-center justify-center
                hover:brightness-110
                transition-all duration-150 ease-smooth
              "
              title="新しい相談"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-[18px] w-[18px]"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                />
              </svg>
            </button>
          </div>

          {/* Account avatar only */}
          {user && (
            <div className="px-2">
              <button
                onClick={() => {
                  router.push(`/main/user/${encodeHandle(user.handle)}`);
                  onClose?.();
                }}
                className="
                  w-full flex items-center justify-center
                  py-2 rounded-lg
                  hover:bg-base-content/5
                  transition-colors duration-150 ease-smooth
                "
                title={`@${user.account}@${user.hostName}`}
              >
                {user.avatarUrl ? (
                  <Image
                    src={user.avatarUrl}
                    alt={user.displayName || user.account}
                    width={38}
                    height={38}
                    className="rounded-full"
                  />
                ) : (
                  <div className="w-[38px] h-[38px] rounded-full bg-linear-to-br from-primary to-secondary flex items-center justify-center text-primary-content text-sm font-bold">
                    {(user.displayName || user.account).charAt(0).toUpperCase()}
                  </div>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
