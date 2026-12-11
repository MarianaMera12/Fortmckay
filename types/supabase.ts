// Generated from the migrated PostgreSQL public schema.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      attendance: {
        Row: {
          id: string;
          member_id: string;
          check_in: string;
          check_out: string | null;
        };
        Insert: {
          id?: string;
          member_id: string;
          check_in?: string;
          check_out?: string | null;
        };
        Update: {
          id?: string;
          member_id?: string;
          check_in?: string;
          check_out?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "members";
            referencedColumns: ["id"];
          },
        ];
      };
      classes: {
        Row: {
          id: string;
          kind: string;
          name: string;
          instructor: string;
          date: string;
          start_time: string;
          end_time: string;
          capacity: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          kind?: string;
          name: string;
          instructor: string;
          date: string;
          start_time: string;
          end_time: string;
          capacity: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          kind?: string;
          name?: string;
          instructor?: string;
          date?: string;
          start_time?: string;
          end_time?: string;
          capacity?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      consents: {
        Row: {
          id: string;
          member_id: string;
          accepted_at: string;
        };
        Insert: {
          id?: string;
          member_id: string;
          accepted_at?: string;
        };
        Update: {
          id?: string;
          member_id?: string;
          accepted_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "consents_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "members";
            referencedColumns: ["id"];
          },
        ];
      };
      golf_members: {
        Row: {
          id: string;
          first_name: string;
          last_name: string;
          phone: string;
          email: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          first_name: string;
          last_name: string;
          phone: string;
          email: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          first_name?: string;
          last_name?: string;
          phone?: string;
          email?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      golf_reservations: {
        Row: {
          id: string;
          golf_member_id: string;
          resource_id: string;
          name: string;
          phone: string;
          email: string;
          players_count: number;
          holes_count: number;
          start_at: string;
          end_at: string;
          status: Database["public"]["Enums"]["golf_reservation_status"];
          source: string;
          created_by: string | null;
          created_at: string;
          updated_at: string;
          cancelled_at: string | null;
        };
        Insert: {
          id?: string;
          golf_member_id: string;
          resource_id: string;
          name: string;
          phone: string;
          email: string;
          players_count: number;
          holes_count: number;
          start_at: string;
          end_at: string;
          status?: Database["public"]["Enums"]["golf_reservation_status"];
          source: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          cancelled_at?: string | null;
        };
        Update: {
          id?: string;
          golf_member_id?: string;
          resource_id?: string;
          name?: string;
          phone?: string;
          email?: string;
          players_count?: number;
          holes_count?: number;
          start_at?: string;
          end_at?: string;
          status?: Database["public"]["Enums"]["golf_reservation_status"];
          source?: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          cancelled_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "golf_reservations_golf_member_id_fkey";
            columns: ["golf_member_id"];
            isOneToOne: false;
            referencedRelation: "golf_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "golf_reservations_resource_id_fkey";
            columns: ["resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["id"];
          },
        ];
      };
      members: {
        Row: {
          id: string;
          first_name: string;
          last_name: string;
          phone: string;
          email: string | null;
          membership_status: string;
          member_id: string | null;
          date_of_birth: string | null;
          address: string | null;
          medical_info: string | null;
          has_consent: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          first_name: string;
          last_name: string;
          phone: string;
          email?: string | null;
          membership_status?: string;
          member_id?: string | null;
          date_of_birth?: string | null;
          address?: string | null;
          medical_info?: string | null;
          has_consent?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          first_name?: string;
          last_name?: string;
          phone?: string;
          email?: string | null;
          membership_status?: string;
          member_id?: string | null;
          date_of_birth?: string | null;
          address?: string | null;
          medical_info?: string | null;
          has_consent?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      reservations: {
        Row: {
          id: string;
          class_id: string;
          name: string;
          phone: string;
          email: string;
          status: string;
          created_at: string;
          reminder_state: string;
          reminder_sent_at: string | null;
          reminder_attempts: number;
          reminder_error: string | null;
          reminder_message_id: string | null;
        };
        Insert: {
          id?: string;
          class_id: string;
          name: string;
          phone: string;
          email: string;
          status?: string;
          created_at?: string;
          reminder_state?: string;
          reminder_sent_at?: string | null;
          reminder_attempts?: number;
          reminder_error?: string | null;
          reminder_message_id?: string | null;
        };
        Update: {
          id?: string;
          class_id?: string;
          name?: string;
          phone?: string;
          email?: string;
          status?: string;
          created_at?: string;
          reminder_state?: string;
          reminder_sent_at?: string | null;
          reminder_attempts?: number;
          reminder_error?: string | null;
          reminder_message_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "reservations_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
        ];
      };
      resources: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          capacity: number;
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string | null;
          capacity: number;
          is_active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string | null;
          capacity?: number;
          is_active?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      class_availability: {
        Row: {
          class_id: string | null;
          capacity: number | null;
          reserved: number | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      claim_gym_reminder: {
        Args: {
          p_active_status: string;
          p_test_id?: string | null;
        };
        Returns: {
          id: string;
          class_id: string;
          name: string;
          email: string;
          class_name: string;
          instructor: string;
          class_date: string;
          class_start_time: string;
          start_at: string;
          reminder_attempts: number;
        }[];
      };
      admin_create_golf_reservation: {
        Args: {
          p_resource_id: string;
          p_start_at: string;
          p_holes_count: number;
          p_players_count: number;
          p_member_id?: string;
          p_first_name?: string;
          p_last_name?: string;
          p_phone?: string;
          p_email?: string;
        };
        Returns: string;
      };
      admin_golf_reservations_on_date: {
        Args: {
          p_date: string;
        };
        Returns: Database["public"]["Tables"]["golf_reservations"]["Row"][];
      };
      admin_search_golf_members: {
        Args: {
          p_search: string;
        };
        Returns: Database["public"]["Tables"]["golf_members"]["Row"][];
      };
      admin_set_golf_reservation_status: {
        Args: {
          p_id: string;
          p_updated_at: string;
          p_status: Database["public"]["Enums"]["golf_reservation_status"];
        };
        Returns: undefined;
      };
      admin_update_golf_reservation: {
        Args: {
          p_id: string;
          p_updated_at: string;
          p_resource_id: string;
          p_start_at: string;
          p_holes_count: number;
          p_players_count: number;
        };
        Returns: undefined;
      };
      create_golf_reservation: {
        Args: {
          p_resource_id: string;
          p_start_at: string;
          p_holes_count: number;
          p_players_count: number;
          p_first_name: string;
          p_last_name: string;
          p_phone: string;
          p_email: string;
        };
        Returns: string;
      };
      golf_availability: {
        Args: {
          p_date: string;
          p_resource_id: string;
          p_holes_count: number;
          p_players_count: number;
          p_exclude_id?: string;
        };
        Returns: {
          start_at: string;
          end_at: string;
          state: string;
        }[];
      };
      is_golf_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      list_golf_resources: {
        Args: {
          p_id?: string;
        };
        Returns: {
          id: string;
          name: string;
          description: string;
          capacity: number;
        }[];
      };
      reserve_class: {
        Args: Database["public"]["Functions"]["reserve_class_with_confirmation"]["Args"];
        Returns: undefined;
      };
      reserve_class_with_confirmation: {
        Args: {
          p_class_id: string;
          p_name: string;
          p_phone: string;
          p_email: string;
        };
        Returns: {
          reservation_id: string;
          name: string;
          email: string;
          class_name: string;
          instructor: string;
          class_date: string;
          class_start_time: string;
          class_end_time: string;
        }[];
      };
    };
    Enums: {
      golf_reservation_status: "confirmed" | "in_progress" | "completed" | "cancelled" | "no_show";
    };
    CompositeTypes: Record<string, never>;
  };
};

type DefaultSchema = Database["public"];

export type Tables<TableName extends keyof DefaultSchema["Tables"]> =
  DefaultSchema["Tables"][TableName]["Row"];

export type TablesInsert<TableName extends keyof DefaultSchema["Tables"]> =
  DefaultSchema["Tables"][TableName]["Insert"];

export type TablesUpdate<TableName extends keyof DefaultSchema["Tables"]> =
  DefaultSchema["Tables"][TableName]["Update"];

export type Enums<EnumName extends keyof DefaultSchema["Enums"]> =
  DefaultSchema["Enums"][EnumName];

export type CompositeTypes<
  CompositeTypeName extends keyof DefaultSchema["CompositeTypes"],
> = DefaultSchema["CompositeTypes"][CompositeTypeName];
