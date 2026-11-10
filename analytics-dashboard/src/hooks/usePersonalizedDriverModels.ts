import { useCallback, useEffect, useState } from "react";
import {
  activateDriverModel,
  calibrateDriverModel,
  deselectDriverModel,
  fetchDriverModel,
  fetchDriverModels,
  fetchDriverModelTraces,
  fetchSelectedDriverModel,
  selectDriverModel,
} from "../api/client";
import type { PdmModel, PdmRegistry, PdmSelected, PdmTraceRow } from "../types";

export function usePersonalizedDriverModels() {
  const [registry, setRegistry] = useState<PdmRegistry | null>(null);
  const [selected, setSelected] = useState<PdmSelected | null>(null);
  const [detail, setDetail] = useState<PdmModel | null>(null);
  const [compare, setCompare] = useState<PdmModel | null>(null);
  const [traces, setTraces] = useState<PdmTraceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [calibrating, setCalibrating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [activationMsg, setActivationMsg] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [reg, sel] = await Promise.all([fetchDriverModels(), fetchSelectedDriverModel()]);
      setRegistry(reg);
      setSelected(sel);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load driver models");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const inspect = useCallback(async (modelId: string) => {
    setError(null);
    try {
      const doc = await fetchDriverModel(modelId);
      setDetail(doc);
      return doc;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load model");
      return null;
    }
  }, []);

  const inspectCompare = useCallback(async (modelId: string) => {
    setError(null);
    try {
      setCompare(await fetchDriverModel(modelId));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load comparison model");
    }
  }, []);

  const calibrate = useCallback(
    async (uids: string[], label?: string) => {
      setCalibrating(true);
      setError(null);
      setStatus(null);
      try {
        const model = await calibrateDriverModel(uids, label);
        setDetail(model);
        setStatus(`Calibrated ${model.model_id}. Live BOX is unchanged.`);
        await reload();
        return model;
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Calibration failed";
        setError(msg);
        return null;
      } finally {
        setCalibrating(false);
      }
    },
    [reload],
  );

  const select = useCallback(
    async (modelId: string) => {
      setError(null);
      try {
        const next = await selectDriverModel(modelId);
        setSelected(next);
        setStatus("Selected for shadow evaluation. Live strategy still uses the Phase 5 corpus prior.");
        return next;
      } catch (e) {
        setError(e instanceof Error ? e.message : "Select failed");
        return null;
      }
    },
    [],
  );

  const restorePhase5 = useCallback(async () => {
    setError(null);
    try {
      const next = await deselectDriverModel();
      setSelected(next);
      setStatus("Restored the default Phase 5 prior source.");
      return next;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Restore failed");
      return null;
    }
  }, []);

  const tryActivate = useCallback(async (modelId: string) => {
    setActivationMsg(null);
    try {
      const res = await activateDriverModel(modelId);
      setActivationMsg(res.reason || "Live activation is blocked.");
    } catch (e) {
      setActivationMsg(e instanceof Error ? e.message : "Activation refused");
    }
  }, []);

  const loadTraces = useCallback(async (modelId: string, sessionUid: string) => {
    setError(null);
    try {
      const res = await fetchDriverModelTraces(modelId, sessionUid, 5);
      setTraces(res.traces ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Trace failed");
      setTraces([]);
    }
  }, []);

  return {
    registry,
    selected,
    detail,
    compare,
    traces,
    loading,
    calibrating,
    error,
    status,
    activationMsg,
    reload,
    inspect,
    inspectCompare,
    calibrate,
    select,
    restorePhase5,
    tryActivate,
    loadTraces,
  };
}
