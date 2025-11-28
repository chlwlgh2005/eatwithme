// Authentication module using Supabase Auth
// Handles sign up, sign in, sign out, and current user session

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

let supabaseClient = null;
let supabaseAvailable = false;
let initPromise = null;

/**
 * Initialize Supabase client if config is available
 */
async function initSupabase() {
  try {
    const { SUPABASE_URL, SUPABASE_ANON_KEY } = await import('./config.js');
    if (SUPABASE_URL && SUPABASE_ANON_KEY && 
        SUPABASE_URL !== "https://YOUR-PROJECT.supabase.co" && 
        SUPABASE_ANON_KEY !== "YOUR_ANON_KEY") {
      supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      supabaseAvailable = true;
      return true;
    }
  } catch (error) {
    console.log('Supabase config not found, using local mode');
  }
  supabaseAvailable = false;
  return false;
}

/**
 * Ensure Supabase is initialized
 */
async function ensureInitialized() {
  if (initPromise) {
    await initPromise;
  } else {
    initPromise = initSupabase();
    await initPromise;
  }
}

// Initialize on module load
initPromise = initSupabase();

/**
 * Sign up a new user with email and password
 * @param {string} email - User email
 * @param {string} password - User password
 * @returns {Promise<{user: object|null, error: Error|null}>}
 */
export async function signUp(email, password) {
  await ensureInitialized();
  if (!supabaseAvailable) {
    return { user: null, error: new Error('Supabase not configured') };
  }

  try {
    const { data, error } = await supabaseClient.auth.signUp({
      email,
      password,
    });

    if (error) {
      return { user: null, error };
    }

    return { user: data.user, error: null };
  } catch (error) {
    return { user: null, error };
  }
}

/**
 * Sign in an existing user with email and password
 * @param {string} email - User email
 * @param {string} password - User password
 * @returns {Promise<{user: object|null, error: Error|null}>}
 */
export async function signIn(email, password) {
  await ensureInitialized();
  if (!supabaseAvailable) {
    return { user: null, error: new Error('Supabase not configured') };
  }

  try {
    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      return { user: null, error };
    }

    return { user: data.user, error: null };
  } catch (error) {
    return { user: null, error };
  }
}

/**
 * Sign out the current user
 * @returns {Promise<{error: Error|null}>}
 */
export async function signOut() {
  await ensureInitialized();
  if (!supabaseAvailable) {
    return { error: new Error('Supabase not configured') };
  }

  try {
    const { error } = await supabaseClient.auth.signOut();
    return { error };
  } catch (error) {
    return { error };
  }
}

/**
 * Get the currently logged-in user
 * @returns {Promise<object|null>} Current user object or null if not logged in
 */
export async function getCurrentUser() {
  await ensureInitialized();
  if (!supabaseAvailable) {
    return null;
  }

  try {
    const { data: { user } } = await supabaseClient.auth.getUser();
    return user;
  } catch (error) {
    console.error('Error getting current user:', error);
    return null;
  }
}

/**
 * Get the Supabase client instance (for use in api.js)
 * @returns {object|null} Supabase client or null
 */
export async function getSupabaseClient() {
  await ensureInitialized();
  return supabaseClient;
}

/**
 * Check if Supabase is available
 * @returns {boolean}
 */
export async function isSupabaseAvailable() {
  await ensureInitialized();
  return supabaseAvailable;
}

