import {
  ArrowClockwiseIcon,
  CaretDownIcon,
  CaretRightIcon,
  CheckCircleIcon,
  CoinsIcon,
  EyeSlashIcon,
  MapPinIcon,
  PackageIcon,
  SortAscendingIcon,
  SquaresFourIcon,
  StarIcon,
  StorefrontIcon,
  TableIcon,
  UserIcon,
  WarningIcon,
  WifiSlashIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useCallback, useState } from 'react';
import {
  Button,
  ListBox,
  ListBoxItem,
  Popover,
  Radio,
  RadioGroup,
  Select,
  SelectValue,
} from 'react-aria-components';

import { Skeleton } from '@/components/kit';
import {
  BulkBar,
  ExportButton,
  FilterTags,
  Paging,
  SearchBox,
  type FilterTag,
} from '@/components/list';
import { Storefront } from '@/components/Storefront';
import { cx } from '@/lib/cx';
import { formatCount, manilaToday, plural } from '@/lib/format';
import { useOnline } from '@/lib/use-online';
import type { StoresSearch } from '@/routes/_console/stores/index';

import {
  exportStores,
  storeCitiesQuery,
  storeCountsQuery,
  storesQuery,
  type Store,
  type StoreFilter,
  type StoreSort,
} from './api';
import {
  CapBar,
  CreditsCell,
  isListed,
  isLowOnCredits,
  isNearFull,
  ListingTag,
  Rating,
  storeState,
} from './parts';

const ALL_AREAS = '__all__';

const SORTS: { id: StoreSort; label: string }[] = [
  { id: 'name', label: 'Name A to Z' },
  { id: '-name', label: 'Name Z to A' },
  { id: 'credits', label: 'Fewest credits' },
  { id: 'bookings', label: 'Most bookings' },
  { id: 'newest', label: 'Newest on AbotSari' },
  { id: 'oldest', label: 'Oldest on AbotSari' },
];

const EMPTY: Record<StoreFilter, string> = {
  all: 'No store has been approved yet.',
  listed: 'No store is listed for shoppers right now.',
  not_listed: 'Every approved store is listed.',
  low_credit: 'Every listed store has more than 5 credits free.',
  near_full: 'No listed store is above 90% full.',
};

export function StoresPage() {
  const search = useSearch({ from: '/_console/stores/' });
  const navigate = useNavigate({ from: '/stores/' });
  const online = useOnline();
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const set = useCallback(
    (patch: Partial<StoresSearch>) => {
      setPicked(new Set());
      void navigate({
        search: (prev) => ({ ...prev, page: 1, ...patch }),
        replace: true,
        resetScroll: false,
      });
    },
    [navigate],
  );
  const onSearch = useCallback((q: string | undefined) => set({ q }), [set]);

  const args = {
    filter: search.filter,
    q: search.q,
    city: search.city,
    sort: search.sort,
    page: search.page,
  };
  const list = useQuery(storesQuery(args));
  const counts = useQuery(storeCountsQuery);
  const cities = useQuery(storeCitiesQuery);
  const c = counts.data;

  const tags: FilterTag<StoreFilter>[] = [
    {
      id: 'all',
      label: 'All stores',
      icon: StorefrontIcon,
      tone: 'o',
      count: c?.all,
    },
    {
      id: 'listed',
      label: 'Listed',
      icon: CheckCircleIcon,
      tone: 't',
      count: c?.listed,
    },
    {
      id: 'not_listed',
      label: 'Not listed',
      icon: EyeSlashIcon,
      tone: 'n',
      count: c?.not_listed,
    },
    {
      id: 'low_credit',
      label: 'Low on credits',
      icon: CoinsIcon,
      tone: 'a',
      count: c?.low_credit,
    },
    {
      id: 'near_full',
      label: 'Above 90% full',
      icon: PackageIcon,
      tone: 'a',
      count: c?.near_full,
    },
  ];

  const fact = !c
    ? counts.isError
      ? "Store counts didn't load"
      : 'Counting stores…'
    : c.low_credit || c.near_full
      ? `${formatCount(c.low_credit)} low on credits, ${formatCount(c.near_full)} above 90% full`
      : `${plural(c.listed, 'store')} listed, all with credits and space`;

  const items = list.data?.items ?? [];
  const toggle = (id: number) =>
    setPicked((now) => {
      const next = new Set(now);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allPicked = items.length > 0 && items.every((s) => picked.has(s.id));

  return (
    <>
      <header className="phead">
        <span className="pgi" aria-hidden="true">
          <StorefrontIcon size={28} weight="duotone" />
        </span>
        <div>
          <h1>Stores</h1>
          <p>{fact}</p>
        </div>
        <div className="acts">
          <ExportButton
            fetchFile={() => exportStores(args)}
            fileName={`stores-${manilaToday()}.xlsx`}
          />
        </div>
      </header>

      <div className="content">
        {!online && (
          <div className="notice n-warn" role="status">
            <WifiSlashIcon size={18} aria-hidden="true" />
            <div>
              <b>You&apos;re offline</b>
              <p>The list shows what last loaded. Changes need the server.</p>
            </div>
          </div>
        )}

        <FilterTags
          label="Show stores"
          tags={tags}
          value={search.filter}
          onChange={(filter) => set({ filter })}
        />

        <div className="tools">
          <SearchBox
            label="Search stores"
            placeholder="Store or owner name"
            value={search.q}
            onChange={onSearch}
          />
          <Select
            aria-label="Area"
            selectedKey={search.city ?? ALL_AREAS}
            onSelectionChange={(key) =>
              set({ city: key === ALL_AREAS ? undefined : String(key) })
            }
          >
            <Button className={cx('fchip tall', search.city && 'on')}>
              <MapPinIcon size={14} aria-hidden="true" />
              <SelectValue />
              <CaretDownIcon size={14} aria-hidden="true" className="ml-auto" />
            </Button>
            <Popover placement="bottom start" offset={6}>
              <ListBox className="menu opts">
                <ListBoxItem id={ALL_AREAS}>All areas</ListBoxItem>
                {(cities.data ?? []).map((name) => (
                  <ListBoxItem key={name} id={name}>
                    {name}
                  </ListBoxItem>
                ))}
                {search.city && !(cities.data ?? []).includes(search.city) && (
                  <ListBoxItem id={search.city}>{search.city}</ListBoxItem>
                )}
              </ListBox>
            </Popover>
          </Select>
          <Select
            aria-label="Sort"
            selectedKey={search.sort}
            onSelectionChange={(key) => set({ sort: key as StoreSort })}
          >
            <Button className="fchip tall">
              <SortAscendingIcon size={14} aria-hidden="true" />
              <SelectValue />
              <CaretDownIcon size={14} aria-hidden="true" className="ml-auto" />
            </Button>
            <Popover placement="bottom start" offset={6}>
              <ListBox className="menu opts" items={SORTS}>
                {(item) => <ListBoxItem id={item.id}>{item.label}</ListBoxItem>}
              </ListBox>
            </Popover>
          </Select>
          <RadioGroup
            className="seg ml-auto"
            aria-label="Show as"
            orientation="horizontal"
            value={search.view}
            onChange={(view) => set({ view: view as 'table' | 'cards' })}
          >
            <Radio value="table">
              <TableIcon size={16} aria-hidden="true" className="mr-1.5" />
              Table
            </Radio>
            <Radio value="cards">
              <SquaresFourIcon
                size={16}
                aria-hidden="true"
                className="mr-1.5"
              />
              Cards
            </Radio>
          </RadioGroup>
        </div>

        {picked.size > 0 && (
          <BulkBar
            count={picked.size}
            noun={picked.size === 1 ? 'store' : 'stores'}
            onClear={() => setPicked(new Set())}
          >
            <ExportButton
              className="btn sec sm"
              label="Export selected"
              fetchFile={() => exportStores(args, [...picked])}
              fileName={`stores-selected-${manilaToday()}.xlsx`}
            />
          </BulkBar>
        )}

        {list.isError && !list.data ? (
          <div className="notice n-warn" role="alert">
            <WarningIcon size={18} aria-hidden="true" />
            <div>
              <b>The stores didn&apos;t load</b>
              <p>{list.error.message}</p>
            </div>
            <div className="acts">
              <button
                type="button"
                className="btn sec sm"
                onClick={() => void list.refetch()}
              >
                <ArrowClockwiseIcon size={16} aria-hidden="true" />
                Retry
              </button>
            </div>
          </div>
        ) : !list.data ? (
          <section
            className="card flush"
            aria-busy="true"
            aria-label="Loading stores"
          >
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="skrow">
                <Skeleton width="40px" height={31} radius={8} />
                <Skeleton width="30%" />
                <Skeleton width="15%" />
                <Skeleton width="20%" />
              </div>
            ))}
          </section>
        ) : items.length === 0 ? (
          <section className="card empty">
            <span className="itl lg itl-n" aria-hidden="true">
              <StorefrontIcon size={27} weight="duotone" />
            </span>
            <b>No stores here</b>
            <p>
              {search.q || search.city
                ? `Nothing matches ${[search.q && `"${search.q}"`, search.city].filter(Boolean).join(' in ')}.`
                : EMPTY[search.filter]}
            </p>
            {(search.q || search.city || search.filter !== 'all') && (
              <button
                type="button"
                className="btn sec sm"
                onClick={() =>
                  set({ q: undefined, city: undefined, filter: 'all' })
                }
              >
                Show all stores
              </button>
            )}
          </section>
        ) : search.view === 'cards' ? (
          <>
            <ul className="sgrid" aria-busy={list.isFetching || undefined}>
              {items.map((store) => (
                <li key={store.id}>
                  <StoreCard store={store} />
                </li>
              ))}
            </ul>
            <section className="card flush">
              <Paging
                page={list.data.page}
                lastPage={list.data.lastPage}
                shown={items.length}
                total={list.data.total}
                onPage={(page) => set({ page })}
              />
            </section>
          </>
        ) : (
          <section
            className="card flush"
            aria-busy={list.isFetching || undefined}
          >
            <div className="tscroll">
              <table className="tbl stbl">
                <thead>
                  <tr>
                    <th scope="col">
                      <span className="who">
                        <input
                          type="checkbox"
                          className="ckb"
                          aria-label="Select all stores on this page"
                          checked={allPicked}
                          onChange={() =>
                            setPicked(
                              allPicked
                                ? new Set()
                                : new Set(items.map((s) => s.id)),
                            )
                          }
                        />
                        Store
                      </span>
                    </th>
                    <th scope="col">Area</th>
                    <th scope="col">Listing</th>
                    <th scope="col">Parcel space</th>
                    <th scope="col" className="r">
                      Credits
                    </th>
                    <th scope="col" className="r">
                      Bookings
                    </th>
                    <th scope="col" className="r">
                      Rating
                    </th>
                    <th scope="col" className="r">
                      <span className="vh">Open</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((store) => (
                    <tr
                      key={store.id}
                      className={cx(
                        !isListed(store) && 'off',
                        picked.has(store.id) && 'picked',
                      )}
                    >
                      <td>
                        <span className="who">
                          <input
                            type="checkbox"
                            className="ckb"
                            aria-label={`Select ${store.name}`}
                            checked={picked.has(store.id)}
                            onChange={() => toggle(store.id)}
                          />
                          <Storefront
                            seed={store.id}
                            width={40}
                            label={store.name}
                            state={storeState(store)}
                          />
                          <span className="min-w-0">
                            <b className="trunc">{store.name}</b>
                            <small className="trunc">{store.owner?.name}</small>
                          </span>
                        </span>
                      </td>
                      <td>
                        {store.barangay}
                        <br />
                        <small className="sub">{store.city}</small>
                      </td>
                      <td>
                        <ListingTag store={store} />
                      </td>
                      <td>
                        <CapBar capacity={store.capacity} />
                      </td>
                      <td className="r">
                        <CreditsCell store={store} />
                      </td>
                      <td className="r">
                        {formatCount(store.bookings_count ?? 0)}
                      </td>
                      <td className="r">
                        <Rating store={store} />
                      </td>
                      <td className="r">
                        <Link
                          to="/stores/$storeId"
                          params={{ storeId: String(store.id) }}
                          className="btn sec sm"
                          aria-label={`Open ${store.name}`}
                        >
                          Open
                          <CaretRightIcon size={14} aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Paging
              page={list.data.page}
              lastPage={list.data.lastPage}
              shown={items.length}
              total={list.data.total}
              onPage={(page) => set({ page })}
            />
          </section>
        )}
      </div>
    </>
  );
}

function StoreCard({ store }: { store: Store }) {
  const off = !isListed(store);
  return (
    <Link
      to="/stores/$storeId"
      params={{ storeId: String(store.id) }}
      className={cx('card scard', off && 'off')}
    >
      <span className="sct">
        <Storefront
          seed={store.id}
          width={84}
          label={store.name}
          state={storeState(store)}
        />
        <span className="scn">
          <b>{store.name}</b>
          <small>
            <UserIcon size={14} aria-hidden="true" />
            {store.owner?.name}
          </small>
          <small>
            <MapPinIcon size={14} aria-hidden="true" />
            {store.barangay}, {store.city}
          </small>
        </span>
      </span>
      <span className="sctags">
        <ListingTag store={store} />
        {isLowOnCredits(store) && (
          <span className="pill p-wait">
            <CoinsIcon size={14} weight="bold" aria-hidden="true" />
            {plural(store.credits.available, 'credit')} left
          </span>
        )}
        {!off && isNearFull(store) && (
          <span className="pill p-wait">
            <PackageIcon size={14} weight="bold" aria-hidden="true" />
            Near full
          </span>
        )}
      </span>
      <CapBar capacity={store.capacity} />
      <span className="scs">
        <span>
          <CoinsIcon size={18} weight="duotone" aria-hidden="true" />
          <b>{formatCount(store.credits.available)}</b>
          <small>credits</small>
        </span>
        <span>
          <PackageIcon size={18} weight="duotone" aria-hidden="true" />
          <b>{formatCount(store.bookings_count ?? 0)}</b>
          <small>bookings</small>
        </span>
        <span>
          <StarIcon size={18} weight="fill" aria-hidden="true" />
          <b>
            {store.ratings_avg === null ? '–' : store.ratings_avg.toFixed(1)}
          </b>
          <small>rating</small>
        </span>
      </span>
    </Link>
  );
}
