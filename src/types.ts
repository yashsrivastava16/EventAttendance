export interface Attendee {
  id: string;
  name: string;
  email: string;
  ticket_id: string;
  status: 'present' | 'pending';
  checked_in_at: string | null;
}

export interface Stats {
  total: number;
  checked_in: number;
  percentage: number;
}

export interface UploadResponse {
  added: number;
  duplicates: number;
  errors: string[];
}
