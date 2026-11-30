import {
  CaretDownIcon,
  ChartBarIcon,
  CoinsIcon,
  FileTextIcon,
  GearIcon,
  HouseIcon,
  ShieldCheckIcon,
  SignOutIcon,
  StorefrontIcon,
  TrayIcon,
  UsersIcon,
} from '@phosphor-icons/react';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Link, Outlet } from '@tanstack/react-router';
import {
  Button,
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
} from 'react-aria-components';

import { meQuery } from '@/features/auth/api';
import { signOut } from '@/features/auth/sign-out';
import { DataAsOf } from '@/features/overview/DataAsOf';
import { attentionQuery } from '@/features/overview/queries';
import { formatTime } from '@/lib/format';
import { getSession } from '@/lib/token';

import { Brand } from './kit';

type Count = number | 'err' | undefined;

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');

function NavCount({ count, noun }: { count: Count; noun: string }) {
  if (count === 'err') {
    return (
      <span
        className="c err"
        title={`${noun} count didn't load`}
        aria-hidden="true"
      >
        !
      </span>
    );
  }
  // The number is read out in the item's hidden text, so the sticker itself stays silent.
  return count ? (
    <span className="c" aria-hidden="true">
      {count}
    </span>
  ) : null;
}

function Side() {
  const { data: me } = useSuspenseQuery(meQuery);
  const attention = useQuery(attentionQuery);
  const counts = attention.data;
  const failed = attention.isError && !counts;
  const apps: Count = failed ? 'err' : counts?.applications_waiting.count;
  const alerts: Count = failed
    ? 'err'
    : counts
      ? counts.alerts.errors + counts.alerts.warnings
      : undefined;

  return (
    <aside className="side" aria-label="Admin navigation">
      <div className="awning" aria-hidden="true" />
      <Brand />
      <nav className="flex flex-col gap-0.5" aria-label="Pages">
        <span className="navh">Today</span>
        <Link
          to="/"
          className="nav"
          activeProps={{ 'aria-current': 'page' }}
          activeOptions={{ exact: true, includeSearch: false }}
        >
          <span className="nt" aria-hidden="true">
            <HouseIcon size={19} weight="duotone" />
          </span>
          <span className="lbt">Overview</span>
        </Link>
        <Link
          to="/applications"
          className="nav"
          activeProps={{ 'aria-current': 'page' }}
          activeOptions={{ includeSearch: false }}
        >
          <span className="nt" aria-hidden="true">
            <TrayIcon size={19} weight="duotone" />
          </span>
          <span className="lbt">Store applications</span>
          <NavCount count={apps} noun="waiting" />
          <span className="vh">
            {apps === 'err'
              ? ", waiting count didn't load"
              : apps
                ? `, ${apps} waiting`
                : ''}
          </span>
        </Link>
        <span className="navh">Network</span>
        <Link
          to="/stores"
          className="nav"
          activeProps={{ 'aria-current': 'page' }}
          activeOptions={{ includeSearch: false }}
        >
          <span className="nt" aria-hidden="true">
            <StorefrontIcon size={19} weight="duotone" />
          </span>
          <span className="lbt">Stores</span>
        </Link>
        <Link
          to="/shoppers"
          className="nav nv-t"
          activeProps={{ 'aria-current': 'page' }}
          activeOptions={{ includeSearch: false }}
        >
          <span className="nt" aria-hidden="true">
            <UsersIcon size={19} weight="duotone" />
          </span>
          <span className="lbt">Online Shoppers</span>
        </Link>
        <span className="navh">Insight</span>
        <Link
          to="/analytics"
          className="nav nv-t"
          activeProps={{ 'aria-current': 'page' }}
          activeOptions={{ includeSearch: false }}
        >
          <span className="nt" aria-hidden="true">
            <ChartBarIcon size={19} weight="duotone" />
          </span>
          <span className="lbt">Analytics</span>
        </Link>
        <Link
          to="/reports"
          className="nav nv-i"
          activeProps={{ 'aria-current': 'page' }}
          activeOptions={{ includeSearch: false }}
        >
          <span className="nt" aria-hidden="true">
            <FileTextIcon size={19} weight="duotone" />
          </span>
          <span className="lbt">Reports</span>
        </Link>
        <span className="navh">Setup</span>
        <Link
          to="/plans"
          className="nav nv-a"
          activeProps={{ 'aria-current': 'page' }}
          activeOptions={{ includeSearch: false }}
        >
          <span className="nt" aria-hidden="true">
            <CoinsIcon size={19} weight="duotone" />
          </span>
          <span className="lbt">Credit plans</span>
        </Link>
      </nav>
      <div className="foot">
        <Link
          to="/audit"
          className="nav nv-i"
          activeProps={{ 'aria-current': 'page' }}
          activeOptions={{ includeSearch: false }}
        >
          <span className="nt" aria-hidden="true">
            <ShieldCheckIcon size={19} weight="duotone" />
          </span>
          <span className="lbt">Audit log</span>
        </Link>
        <Link
          to="/system"
          className="nav nv-i"
          activeProps={{ 'aria-current': 'page' }}
          activeOptions={{ includeSearch: false }}
        >
          <span className="nt" aria-hidden="true">
            <GearIcon size={19} weight="duotone" />
          </span>
          <span className="lbt">System</span>
          <NavCount count={alerts} noun="alerts" />
          <span className="vh">
            {alerts === 'err'
              ? ", alert count didn't load"
              : alerts
                ? `, ${alerts} alerts`
                : ''}
          </span>
        </Link>
      </div>
      <div className="me">
        <span className="av" aria-hidden="true">
          {initials(me.name)}
        </span>
        <div>
          <b>{me.name}</b>
          <small className="text-sub">Administrator</small>
        </div>
        <button
          type="button"
          className="out"
          aria-label="Sign out"
          onClick={() => void signOut()}
        >
          <SignOutIcon size={16} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}

function AccountMenu() {
  const { data: me } = useSuspenseQuery(meQuery);
  const endsAt = getSession()?.expiresAt;
  return (
    <MenuTrigger>
      <Button className="acct" aria-label={`Account, ${me.name}`}>
        <span
          className="av"
          style={{ width: 30, height: 30, lineHeight: '30px' }}
          aria-hidden="true"
        >
          {initials(me.name)}
        </span>
        {me.first_name}
        <CaretDownIcon size={16} aria-hidden="true" />
      </Button>
      <Popover placement="bottom end" offset={6}>
        <div className="menu">
          <div className="mh">
            <div className="flex items-center gap-2.5">
              <span className="av lg" aria-hidden="true">
                {initials(me.name)}
              </span>
              <div className="min-w-0">
                <b className="block truncate">{me.name}</b>
                <small className="text-sub block truncate">{me.email}</small>
              </div>
            </div>
            {endsAt && (
              <p className="help mt-2.5">
                Administrator. This session ends at{' '}
                <b className="text-ink">{formatTime(endsAt)}</b>.
              </p>
            )}
          </div>
          <Menu
            aria-label="Account"
            onAction={(key) => key === 'sign-out' && void signOut()}
          >
            <MenuItem id="sign-out" className="border-hair border-t">
              <SignOutIcon size={16} aria-hidden="true" />
              Sign out
            </MenuItem>
          </Menu>
        </div>
      </Popover>
    </MenuTrigger>
  );
}

export function ConsoleShell() {
  return (
    <div className="frame">
      <a className="skip" href="#page">
        Skip to page content
      </a>
      <Side />
      <main id="page" className="main" tabIndex={-1}>
        <div className="topbar">
          <span className="flex-1" />
          <DataAsOf />
          <AccountMenu />
        </div>
        <Outlet />
      </main>
    </div>
  );
}
