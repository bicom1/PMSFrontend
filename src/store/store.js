import { configureStore } from '@reduxjs/toolkit';
import authReducer from './authSlice.js';

export const store = configureStore({
  reducer: { auth: authReducer },
});

export function homeFor(role) {
  if (role === 'ADMIN') return '/admin';
  if (role === 'DOCTOR') return '/doctor';
  if (role === 'RECEPTIONIST') return '/reception';
  if (role === 'SALES_AGENT') return '/sales/reports';
  return '/manager';
}
