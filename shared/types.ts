export interface Message {
  id: number;
  nickname: string;
  content: string;
  timestamp: string;
}

export interface Drawing {
  id: number;
  name: string;
  author: string;
  imageData: string;
  timestamp: string;
  score: number;
  upvotes: number;
  downvotes: number;
}

export type VoteType = "up" | "down";

export interface PowChallenge {
  challengeId: string;
  prefix: string;
  difficulty: number;
  expiresAt: number;
}

export interface PowPayload {
  challengeId: string;
  nonce: number;
  hash: string;
}

export interface Score {
  name: string;
  score: number;
  date: string;
  prestige: number;
  color: string;
}

export interface SeasonsResponse {
  seasons: number[];
  currentSeason: number;
}

export interface Track {
  title: string;
  artist: string;
  url: string;
}

export type ChatServerEvent =
  | { type: "initial_messages"; messages: Message[] }
  | { type: "new_message"; message: Message }
  | { type: "error"; message: string };

export type ChatClientEvent = { type: "chat_message"; nickname: string; content: string };

export interface ClickerSession {
  id: string;
  state: import("./clicker").ClickerState;
}
