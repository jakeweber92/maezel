export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      account_settings: {
        Row: {
          appearance: Database['public']['Enums']['appearance'];
          shows_last_feed_on_cards: boolean;
          shows_last_pee_on_cards: boolean;
          shows_last_poop_on_cards: boolean;
          shows_sleep_on_cards: boolean;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          appearance?: Database['public']['Enums']['appearance'];
          shows_last_feed_on_cards?: boolean;
          shows_last_pee_on_cards?: boolean;
          shows_last_poop_on_cards?: boolean;
          shows_sleep_on_cards?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          appearance?: Database['public']['Enums']['appearance'];
          shows_last_feed_on_cards?: boolean;
          shows_last_pee_on_cards?: boolean;
          shows_last_poop_on_cards?: boolean;
          shows_sleep_on_cards?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      bottle_feeds: {
        Row: {
          milk: Database['public']['Enums']['milk'];
          oz: number;
          timeline_entry_id: string;
        };
        ComputedFields: never;
        Insert: {
          milk: Database['public']['Enums']['milk'];
          oz: number;
          timeline_entry_id: string;
        };
        Update: {
          milk?: Database['public']['Enums']['milk'];
          oz?: number;
          timeline_entry_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'bottle_feeds_timeline_entry_id_fkey';
            columns: ['timeline_entry_id'];
            isOneToOne: true;
            referencedRelation: 'timeline_entries';
            referencedColumns: ['id'];
          },
        ];
      };
      breastfeeds: {
        Row: {
          child_id: string;
          ended_at: string | null;
          paused_seconds: number;
          paused_since: string | null;
          timeline_entry_id: string;
        };
        ComputedFields: never;
        Insert: {
          child_id: string;
          ended_at?: string | null;
          paused_seconds?: number;
          paused_since?: string | null;
          timeline_entry_id: string;
        };
        Update: {
          child_id?: string;
          ended_at?: string | null;
          paused_seconds?: number;
          paused_since?: string | null;
          timeline_entry_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'breastfeeds_timeline_entry_fkey';
            columns: ['timeline_entry_id', 'child_id'];
            isOneToOne: true;
            referencedRelation: 'timeline_entries';
            referencedColumns: ['id', 'child_id'];
          },
        ];
      };
      children: {
        Row: {
          color: string | null;
          household_id: string;
          id: string;
          name: string;
          slot: number;
        };
        ComputedFields: never;
        Insert: {
          color?: string | null;
          household_id: string;
          id?: string;
          name: string;
          slot: number;
        };
        Update: {
          color?: string | null;
          household_id?: string;
          id?: string;
          name?: string;
          slot?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'children_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      diaper_changes: {
        Row: {
          contents: Database['public']['Enums']['diaper_contents'];
          timeline_entry_id: string;
        };
        ComputedFields: never;
        Insert: {
          contents: Database['public']['Enums']['diaper_contents'];
          timeline_entry_id: string;
        };
        Update: {
          contents?: Database['public']['Enums']['diaper_contents'];
          timeline_entry_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'diaper_changes_timeline_entry_id_fkey';
            columns: ['timeline_entry_id'];
            isOneToOne: true;
            referencedRelation: 'timeline_entries';
            referencedColumns: ['id'];
          },
        ];
      };
      household_invites: {
        Row: {
          accepted_at: string | null;
          accepted_by: string | null;
          code: string;
          created_at: string;
          created_by: string | null;
          expires_at: string;
          household_id: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          code: string;
          created_at?: string;
          created_by?: string | null;
          expires_at?: string;
          household_id: string;
        };
        Update: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          code?: string;
          created_at?: string;
          created_by?: string | null;
          expires_at?: string;
          household_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'household_invites_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      household_members: {
        Row: {
          created_at: string;
          display_name: string | null;
          household_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          display_name?: string | null;
          household_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          display_name?: string | null;
          household_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'household_members_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      households: {
        Row: {
          created_at: string;
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      invite_code_attempts: {
        Row: {
          attempted_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempted_at?: string;
          user_id: string;
        };
        Update: {
          attempted_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      note_children: {
        Row: {
          child_id: string;
          household_id: string;
          kind: Database['public']['Enums']['timeline_entry_kind'];
          timeline_entry_id: string;
        };
        ComputedFields: never;
        Insert: {
          child_id: string;
          household_id: string;
          kind?: Database['public']['Enums']['timeline_entry_kind'];
          timeline_entry_id: string;
        };
        Update: {
          child_id?: string;
          household_id?: string;
          kind?: Database['public']['Enums']['timeline_entry_kind'];
          timeline_entry_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'note_children_child_fkey';
            columns: ['child_id', 'household_id'];
            isOneToOne: false;
            referencedRelation: 'children';
            referencedColumns: ['id', 'household_id'];
          },
          {
            foreignKeyName: 'note_children_timeline_entry_fkey';
            columns: ['timeline_entry_id', 'household_id', 'kind'];
            isOneToOne: false;
            referencedRelation: 'timeline_entries';
            referencedColumns: ['id', 'household_id', 'kind'];
          },
        ];
      };
      sleeps: {
        Row: {
          child_id: string;
          ended_at: string | null;
          timeline_entry_id: string;
        };
        ComputedFields: never;
        Insert: {
          child_id: string;
          ended_at?: string | null;
          timeline_entry_id: string;
        };
        Update: {
          child_id?: string;
          ended_at?: string | null;
          timeline_entry_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'sleeps_timeline_entry_fkey';
            columns: ['timeline_entry_id', 'child_id'];
            isOneToOne: true;
            referencedRelation: 'timeline_entries';
            referencedColumns: ['id', 'child_id'];
          },
        ];
      };
      timeline_entries: {
        Row: {
          child_id: string | null;
          created_at: string;
          created_by: string | null;
          happened_at: string;
          household_id: string;
          id: string;
          kind: Database['public']['Enums']['timeline_entry_kind'];
          note: string | null;
        };
        ComputedFields: never;
        Insert: {
          child_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          happened_at?: string;
          household_id: string;
          id?: string;
          kind: Database['public']['Enums']['timeline_entry_kind'];
          note?: string | null;
        };
        Update: {
          child_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          happened_at?: string;
          household_id?: string;
          id?: string;
          kind?: Database['public']['Enums']['timeline_entry_kind'];
          note?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'timeline_entries_child_fkey';
            columns: ['child_id', 'household_id'];
            isOneToOne: false;
            referencedRelation: 'children';
            referencedColumns: ['id', 'household_id'];
          },
          {
            foreignKeyName: 'timeline_entries_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_invite: { Args: { display_name: string; invite_code: string }; Returns: Json };
      delete_household_invite: { Args: { invite_code: string }; Returns: undefined };
      delete_my_account: { Args: Record<PropertyKey, never>; Returns: undefined };
      finish_breastfeed: {
        Args: { ended_at: string; note: string; timeline_entry_id: string };
        Returns: undefined;
      };
      get_household_invite: { Args: { invite_code: string }; Returns: Json };
      leave_household: { Args: Record<PropertyKey, never>; Returns: undefined };
      my_household_ids: { Args: Record<PropertyKey, never>; Returns: string[] };
      save_bottles: {
        Args: {
          bottles: Database['public']['CompositeTypes']['bottle_to_save'][];
          happened_at: string;
        };
        Returns: undefined;
      };
      save_breastfeed: {
        Args: {
          child_id: string;
          ended_at?: string;
          note?: string;
          paused_seconds: number;
          started_at: string;
        };
        Returns: string;
      };
      save_diaper_changes: {
        Args: {
          diaper_changes: Database['public']['CompositeTypes']['diaper_change_to_save'][];
          happened_at: string;
        };
        Returns: undefined;
      };
      save_household: {
        Args: {
          babies: Database['public']['CompositeTypes']['baby_to_save'][];
          display_name: string;
        };
        Returns: string;
      };
      save_household_invite: {
        Args: Record<PropertyKey, never>;
        Returns: {
          code: string;
          expires_at: string;
        }[];
      };
      save_note: {
        Args: { child_ids: string[]; happened_at: string; household_id: string; text: string };
        Returns: undefined;
      };
      save_sleeps: {
        Args: { child_ids: string[]; fell_asleep_at: string; woke_up_at?: string };
        Returns: undefined;
      };
    };
    Enums: {
      appearance: 'system' | 'light' | 'dark';
      diaper_contents: 'pee' | 'poop' | 'both';
      milk: 'formula' | 'breast_milk';
      timeline_entry_kind: 'bottle' | 'breast' | 'note' | 'diaper' | 'sleep';
    };
    CompositeTypes: {
      baby_to_save: {
        name: string | null;
        color: string | null;
      };
      bottle_to_save: {
        child_id: string | null;
        oz: number | null;
        milk: Database['public']['Enums']['milk'] | null;
        note: string | null;
      };
      diaper_change_to_save: {
        child_id: string | null;
        contents: Database['public']['Enums']['diaper_contents'] | null;
        note: string | null;
      };
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      appearance: ['system', 'light', 'dark'],
      diaper_contents: ['pee', 'poop', 'both'],
      milk: ['formula', 'breast_milk'],
      timeline_entry_kind: ['bottle', 'breast', 'note', 'diaper', 'sleep'],
    },
  },
} as const;
