export interface Complaint { id: number; title: string; description: string; category: string; image: string | null;
  address: string; latitude: number; longitude: number; status: string; created_at: string; priority?: 'High' | 'Medium' | 'Low'; deadline_at?: string | null; resolution_image?: string | null; completion_remarks?: string | null; user_resolution_image?: string | null; user_completion_remarks?: string | null; assigned_worker_name?: string | null; }
export type Point = { latitude: number; longitude: number };
