import axios from "axios";
import { supabase } from "./supabase";

export const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000/api").replace(/\/$/, "");

// One place to talk to the Django API. Every request carries the person's
// Supabase login token, so the API knows who is asking.
export const api = axios.create({ baseURL: API_URL, timeout: 20000 });

api.interceptors.request.use(async (config) => {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Turns any API error into one sentence a person can understand.
export function errorMessage(error, fallback = "Something went wrong. Please try again.") {
  if (error?.response?.data?.message) return error.response.data.message;
  if (error?.code === "ECONNABORTED") return "The server took too long to answer. Please try again.";
  if (error && !error.response && error.isAxiosError) {
    return "Can't reach the CivicPulse server. Check your internet connection.";
  }
  return error?.message || fallback;
}
