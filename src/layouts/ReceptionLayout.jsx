import { Outlet } from 'react-router-dom';
import AppShell from '../components/layout/AppShell.jsx';
import { receptionistNav } from '../constants/navigation.js';

export default function ReceptionLayout() {
  return <AppShell items={receptionistNav}><Outlet /></AppShell>;
}
