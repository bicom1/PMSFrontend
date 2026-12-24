import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { api } from '../services/api.js';
import { clearPersistedSession, persistSession, readPersistedSession, setAccessToken } from '../services/token.js';

export const bootstrapAuth = createAsyncThunk('auth/bootstrap', async () => {
  const body = await api.post('/auth/refresh');
  return body.data;
});

const persisted = readPersistedSession();
if (persisted?.accessToken) setAccessToken(persisted.accessToken);

const authSlice = createSlice({
  name: 'auth',
  initialState: persisted
    ? { user: persisted.user, accessToken: persisted.accessToken, status: 'authenticated' }
    : { user: null, accessToken: null, status: 'anonymous' },
  reducers: {
    setSession(state, action) {
      state.user = action.payload.user;
      state.accessToken = action.payload.accessToken;
      state.status = 'authenticated';
      persistSession(action.payload.user, action.payload.accessToken);
    },
    clearSession(state) {
      state.user = null;
      state.accessToken = null;
      state.status = 'anonymous';
      clearPersistedSession();
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(bootstrapAuth.pending, (state) => {
        // Keep the current paint. Login and cached sessions stay visible while refresh runs.
        if (state.status !== 'authenticated' && state.status !== 'anonymous') state.status = 'anonymous';
      })
      .addCase(bootstrapAuth.fulfilled, (state, action) => {
        state.user = action.payload.user;
        state.accessToken = action.payload.accessToken;
        state.status = 'authenticated';
        persistSession(action.payload.user, action.payload.accessToken);
      })
      .addCase(bootstrapAuth.rejected, (state) => {
        state.user = null;
        state.accessToken = null;
        state.status = 'anonymous';
        clearPersistedSession();
      });
  },
});

export const { setSession, clearSession } = authSlice.actions;
export default authSlice.reducer;
