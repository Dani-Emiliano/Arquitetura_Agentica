// Tipos do schema público, escritos à mão a partir de supabase/migrations/.
// Não há projeto Supabase neste ambiente para gerar com `supabase gen types`.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      tasks: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          status: string;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: { title: string };
        Update: { status?: string };
        Relationships: [];
      };
      analytics_events: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          properties: Json;
          created_at: string;
        };
        Insert: { name: string; properties?: Json };
        Update: Record<string, never>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
