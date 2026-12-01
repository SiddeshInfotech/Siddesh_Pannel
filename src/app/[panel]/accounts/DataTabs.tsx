'use client';

import { useState } from 'react';
import { FilterTabs } from '@/components/FilterBar';

import SchoolsClient from './SchoolsClient';
import VendorsClient from './VendorsClient';
import ParentsClient from './ParentsClient';

interface DataTabsProps {
  initialSchools: any /* eslint-disable-line @typescript-eslint/no-explicit-any */[];
  initialVendors: any /* eslint-disable-line @typescript-eslint/no-explicit-any */[];
  initialParents: any /* eslint-disable-line @typescript-eslint/no-explicit-any */[];
  initialTab?: 'schools' | 'vendors' | 'parents';
}

export default function DataTabs({
  initialSchools,
  initialVendors,
  initialParents,
  initialTab = 'vendors',
}: DataTabsProps) {
  const [activeTab, setActiveTab] = useState<'schools' | 'vendors' | 'parents'>(initialTab);
  const [prevInitialTab, setPrevInitialTab] = useState(initialTab);

  if (initialTab !== prevInitialTab) {
    setPrevInitialTab(initialTab);
    setActiveTab(initialTab);
  }

  const tabs = [
    { key: 'vendors' as const, label: 'Vendors', count: initialVendors.length },
    { key: 'schools' as const, label: 'Schools', count: initialSchools.length },
    { key: 'parents' as const, label: 'Parents', count: initialParents.length },
  ];

  const tabsNode = (
    <FilterTabs
      label="Account types"
      selected={activeTab}
      items={tabs.map(({ key, label, count }) => ({ id: key, label, count, onSelect: () => setActiveTab(key) }))}
    />
  );

  return (
    <div className="transition-all duration-300">
      {activeTab === 'schools' && <SchoolsClient initialSchools={initialSchools} tabsNode={tabsNode} />}
      {activeTab === 'vendors' && <VendorsClient initialVendors={initialVendors} tabsNode={tabsNode} />}
      {activeTab === 'parents' && <ParentsClient initialParents={initialParents} tabsNode={tabsNode} />}
    </div>
  );
}
