import { Outlet } from 'react-router-dom';
import AppShell from '../components/layout/AppShell.jsx';
import { salesAgentNav } from '../constants/navigation.js';

export default function SalesLayout() {
  return <AppShell items={salesAgentNav}><Outlet /></AppShell>;
}
