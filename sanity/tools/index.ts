import type { Tool } from 'sanity';
import { HomeIcon } from '@sanity/icons/Home';
import { ImagesIcon } from '@sanity/icons/Images';
import { Catalogue } from './Catalogue';
import { Dashboard } from './Dashboard';

export const dashboardTool: Tool = {
  name: 'dashboard',
  title: 'Tableau de bord',
  icon: HomeIcon,
  component: Dashboard,
};

export const catalogueTool: Tool = {
  name: 'catalogue',
  title: 'Catalogue',
  icon: ImagesIcon,
  component: Catalogue,
};
