export enum GamePhase {
  LOBBY = 'LOBBY',
  PAIRING = 'PAIRING',
  DECISION = 'DECISION',
  REVEAL = 'REVEAL'
}

export enum Choice {
  NONE = 'NONE',
  COOPERATE = 'COOPERATE',
  DEFECT = 'DEFECT'
}

export interface Player {
  id: string; // PeerID or unique ID
  name: string;
  choice: Choice;
  score: number;
  connected?: boolean;
}

export interface Pair {
  id: string;
  player1: Player;
  player2: Player;
}

export const PAYOFF_MATRIX = {
  BOTH_COOPERATE: 3,
  BOTH_DEFECT: 1,
  TEMPTATION: 5, // You defect, they cooperate
  SUCKER: 0,     // You cooperate, they defect
};

// --- Networking Types ---

export type MessageType = 'JOIN' | 'VOTE' | 'GAME_STATE' | 'WELCOME';

export interface NetworkMessage {
  type: MessageType;
  payload: any;
}

export interface JoinPayload {
  name: string;
}

export interface VotePayload {
  choice: Choice;
}

export interface GameStatePayload {
  phase: GamePhase;
}