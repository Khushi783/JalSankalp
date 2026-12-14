export interface Complaint { id: number; title: string; description: string; category: string; image: string | null;
  address: string; latitude: number; longitude: number; status: string; created_at: string; }
export type Point = { latitude: number; longitude: number };
