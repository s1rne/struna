import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { Stage } from '../stage';

export const StageCtx = createContext<Stage>(null!);
export const useStage = () => useContext(StageCtx);
