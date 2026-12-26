import { useSyncExternalStore } from "react";
import { getAuthToken, setAuthToken, subscribe, login } from "../api";

export function useAuth() {
  const token = useSyncExternalStore(subscribe, getAuthToken);
  return {
    isAuthed: Boolean(token),
    login: async (password) => setAuthToken((await login(password)).token),
    logout: () => setAuthToken(null),
  };
}
