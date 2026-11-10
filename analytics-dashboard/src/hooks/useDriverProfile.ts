import { useCallback, useEffect, useState } from "react";
import {
  fetchDnaMethodology,
  fetchDnaRaces,
  fetchDriverProfile,
  fetchEngineerPreferences,
  generateDriverProfile,
  saveEngineerPreferences,
} from "../api/client";
import type { DnaEligibleRace, DnaMethodology, DriverProfile, EngineerPreferences } from "../types";

export function useDriverProfile() {
  const [profile, setProfile] = useState<DriverProfile | null>(null);
  const [races, setRaces] = useState<DnaEligibleRace[]>([]);
  const [methodology, setMethodology] = useState<DnaMethodology | null>(null);
  const [preferences, setPreferences] = useState<EngineerPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prefStatus, setPrefStatus] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, r, m, pref] = await Promise.all([
        fetchDriverProfile(),
        fetchDnaRaces(),
        fetchDnaMethodology(),
        fetchEngineerPreferences(),
      ]);
      setProfile(p);
      setRaces(r.races ?? []);
      setMethodology(m);
      setPreferences(pref);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load profile");
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const generate = useCallback(async (uids: string[], name?: string) => {
    setGenerating(true);
    setError(null);
    try {
      const next = await generateDriverProfile(uids, name);
      setProfile(next);
      return next;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Generate failed";
      setError(msg);
      return null;
    } finally {
      setGenerating(false);
    }
  }, []);

  const savePrefs = useCallback(
    async (payload: { driver_display_name?: string; voice?: string; radio_style?: string; push_to_talk?: boolean }) => {
      setSavingPrefs(true);
      setPrefStatus(null);
      try {
        const next = await saveEngineerPreferences(payload);
        setPreferences(next);
        setPrefStatus("Preferences saved. Voice and radio style are not applied to the live engineer.");
        return next;
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Save failed";
        setPrefStatus(msg);
        return null;
      } finally {
        setSavingPrefs(false);
      }
    },
    [],
  );

  return {
    profile,
    races,
    methodology,
    preferences,
    loading,
    generating,
    savingPrefs,
    error,
    prefStatus,
    reload,
    generate,
    savePrefs,
  };
}
