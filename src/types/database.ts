export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18";
  };
  public: {
    Tables: {
      admin_profiles: {
        Row: {
          created_at: string;
          email: string;
          full_name: string;
          id: string;
          is_active: boolean;
          role: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          email: string;
          full_name: string;
          id: string;
          is_active?: boolean;
          role: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          role?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      amen_reactions: {
        Row: {
          created_at: string;
          target_id: string;
          target_type: string;
          voter_hash: string;
        };
        Insert: {
          created_at?: string;
          target_id: string;
          target_type: string;
          voter_hash: string;
        };
        Update: {
          created_at?: string;
          target_id?: string;
          target_type?: string;
          voter_hash?: string;
        };
        Relationships: [];
      };
      contact_messages: {
        Row: {
          created_at: string;
          id: string;
          message_body: string;
          sender_email: string;
          sender_name: string;
          sender_phone: string | null;
          status: string;
          subject: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          message_body: string;
          sender_email: string;
          sender_name: string;
          sender_phone?: string | null;
          status?: string;
          subject: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          message_body?: string;
          sender_email?: string;
          sender_name?: string;
          sender_phone?: string | null;
          status?: string;
          subject?: string;
        };
        Relationships: [];
      };
      events: {
        Row: {
          created_at: string;
          created_by: string | null;
          description: string;
          end_at: string | null;
          flyer_image_url: string | null;
          id: string;
          is_featured: boolean;
          is_published: boolean;
          location: string;
          slug: string;
          start_at: string;
          theme: string | null;
          title: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          description: string;
          end_at?: string | null;
          flyer_image_url?: string | null;
          id?: string;
          is_featured?: boolean;
          is_published?: boolean;
          location: string;
          slug: string;
          start_at: string;
          theme?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          description?: string;
          end_at?: string | null;
          flyer_image_url?: string | null;
          id?: string;
          is_featured?: boolean;
          is_published?: boolean;
          location?: string;
          slug?: string;
          start_at?: string;
          theme?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "events_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "admin_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      first_timers: {
        Row: {
          age_group: string | null;
          birth_day: number | null;
          birth_month: number | null;
          born_again_when: string | null;
          born_again_where: string | null;
          contacted_at: string | null;
          created_at: string;
          email: string | null;
          entry_source: string;
          follow_up_notes: string | null;
          follow_up_status: string;
          full_name: string;
          handled_by: string | null;
          home_address: string | null;
          id: string;
          is_born_again: boolean | null;
          marital_status: string | null;
          nearest_bus_stop: string | null;
          needs_counseling: boolean;
          occupation: string | null;
          phone: string;
          time_available_at_home: string | null;
          title: string | null;
          updated_at: string;
          visit_date: string;
          visit_type: string;
        };
        Insert: {
          age_group?: string | null;
          birth_day?: number | null;
          birth_month?: number | null;
          born_again_when?: string | null;
          born_again_where?: string | null;
          contacted_at?: string | null;
          created_at?: string;
          email?: string | null;
          entry_source?: string;
          follow_up_notes?: string | null;
          follow_up_status?: string;
          full_name: string;
          handled_by?: string | null;
          home_address?: string | null;
          id?: string;
          is_born_again?: boolean | null;
          marital_status?: string | null;
          nearest_bus_stop?: string | null;
          needs_counseling?: boolean;
          occupation?: string | null;
          phone: string;
          time_available_at_home?: string | null;
          title?: string | null;
          updated_at?: string;
          visit_date?: string;
          visit_type: string;
        };
        Update: {
          age_group?: string | null;
          birth_day?: number | null;
          birth_month?: number | null;
          born_again_when?: string | null;
          born_again_where?: string | null;
          contacted_at?: string | null;
          created_at?: string;
          email?: string | null;
          entry_source?: string;
          follow_up_notes?: string | null;
          follow_up_status?: string;
          full_name?: string;
          handled_by?: string | null;
          home_address?: string | null;
          id?: string;
          is_born_again?: boolean | null;
          marital_status?: string | null;
          nearest_bus_stop?: string | null;
          needs_counseling?: boolean;
          occupation?: string | null;
          phone?: string;
          time_available_at_home?: string | null;
          title?: string | null;
          updated_at?: string;
          visit_date?: string;
          visit_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "first_timers_handled_by_fkey";
            columns: ["handled_by"];
            isOneToOne: false;
            referencedRelation: "admin_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      gallery_items: {
        Row: {
          caption: string | null;
          category: string;
          created_at: string;
          created_by: string | null;
          display_order: number;
          id: string;
          image_url: string;
          is_published: boolean;
          title: string;
        };
        Insert: {
          caption?: string | null;
          category?: string;
          created_at?: string;
          created_by?: string | null;
          display_order?: number;
          id?: string;
          image_url: string;
          is_published?: boolean;
          title: string;
        };
        Update: {
          caption?: string | null;
          category?: string;
          created_at?: string;
          created_by?: string | null;
          display_order?: number;
          id?: string;
          image_url?: string;
          is_published?: boolean;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "gallery_items_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "admin_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      hymns: {
        Row: {
          author: string | null;
          category: string | null;
          chorus_en: Json | null;
          chorus_yo: Json | null;
          created_at: string;
          created_by: string | null;
          hymn_number: number;
          id: string;
          is_published: boolean;
          stanzas_en: Json;
          stanzas_yo: Json | null;
          title_en: string;
          title_yo: string | null;
          tune: string | null;
          updated_at: string;
        };
        Insert: {
          author?: string | null;
          category?: string | null;
          chorus_en?: Json | null;
          chorus_yo?: Json | null;
          created_at?: string;
          created_by?: string | null;
          hymn_number: number;
          id?: string;
          is_published?: boolean;
          stanzas_en?: Json;
          stanzas_yo?: Json | null;
          title_en: string;
          title_yo?: string | null;
          tune?: string | null;
          updated_at?: string;
        };
        Update: {
          author?: string | null;
          category?: string | null;
          chorus_en?: Json | null;
          chorus_yo?: Json | null;
          created_at?: string;
          created_by?: string | null;
          hymn_number?: number;
          id?: string;
          is_published?: boolean;
          stanzas_en?: Json;
          stanzas_yo?: Json | null;
          title_en?: string;
          title_yo?: string | null;
          tune?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "hymns_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "admin_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      live_projection_state: {
        Row: {
          active_custom_slide_id: string | null;
          active_hymn_number: number | null;
          custom_notice: Json | null;
          custom_slides: Json;
          font_scale: string;
          id: number;
          language: string;
          mode: string;
          qr_overlay: string;
          queue: Json;
          revision: number;
          slide_type: string;
          stanza_index: number;
          updated_at: string;
          updated_by: string | null;
          video_announcement: Json | null;
        };
        Insert: {
          active_custom_slide_id?: string | null;
          active_hymn_number?: number | null;
          custom_notice?: Json | null;
          custom_slides?: Json;
          font_scale?: string;
          id?: number;
          language?: string;
          mode?: string;
          qr_overlay?: string;
          queue?: Json;
          revision?: number;
          slide_type?: string;
          stanza_index?: number;
          updated_at?: string;
          updated_by?: string | null;
          video_announcement?: Json | null;
        };
        Update: {
          active_custom_slide_id?: string | null;
          active_hymn_number?: number | null;
          custom_notice?: Json | null;
          custom_slides?: Json;
          font_scale?: string;
          id?: number;
          language?: string;
          mode?: string;
          qr_overlay?: string;
          queue?: Json;
          revision?: number;
          slide_type?: string;
          stanza_index?: number;
          updated_at?: string;
          updated_by?: string | null;
          video_announcement?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: "live_projection_state_active_hymn_number_fkey";
            columns: ["active_hymn_number"];
            isOneToOne: false;
            referencedRelation: "hymns";
            referencedColumns: ["hymn_number"];
          },
          {
            foreignKeyName: "live_projection_state_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "admin_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      prayer_requests: {
        Row: {
          created_at: string;
          id: string;
          is_anonymous: boolean;
          is_confidential: boolean;
          request_body: string;
          requester_email: string | null;
          requester_name: string | null;
          requester_phone: string | null;
          status: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          is_anonymous?: boolean;
          is_confidential?: boolean;
          request_body: string;
          requester_email?: string | null;
          requester_name?: string | null;
          requester_phone?: string | null;
          status?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_anonymous?: boolean;
          is_confidential?: boolean;
          request_body?: string;
          requester_email?: string | null;
          requester_name?: string | null;
          requester_phone?: string | null;
          status?: string;
        };
        Relationships: [];
      };
      push_notification_logs: {
        Row: {
          body: string;
          created_at: string;
          error_message: string | null;
          id: string;
          onesignal_notification_id: string | null;
          sent_by: string | null;
          source_id: string | null;
          source_type: string;
          status: string;
          target_url: string;
          title: string;
          topic: string;
        };
        Insert: {
          body: string;
          created_at?: string;
          error_message?: string | null;
          id?: string;
          onesignal_notification_id?: string | null;
          sent_by?: string | null;
          source_id?: string | null;
          source_type: string;
          status: string;
          target_url: string;
          title: string;
          topic: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          error_message?: string | null;
          id?: string;
          onesignal_notification_id?: string | null;
          sent_by?: string | null;
          source_id?: string | null;
          source_type?: string;
          status?: string;
          target_url?: string;
          title?: string;
          topic?: string;
        };
        Relationships: [
          {
            foreignKeyName: "push_notification_logs_sent_by_fkey";
            columns: ["sent_by"];
            isOneToOne: false;
            referencedRelation: "admin_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      sermons: {
        Row: {
          amen_count: number;
          attribution: string | null;
          audio_mp3_url: string | null;
          content_json: Json | null;
          cover_image_url: string | null;
          created_at: string;
          created_by: string | null;
          devotional_text: string;
          id: string;
          is_published: boolean;
          linked_hymn_number: number | null;
          memory_verse: string | null;
          preacher: string;
          scripture_reference: string | null;
          segment_id: string;
          sermon_date: string;
          slug: string;
          title: string;
          updated_at: string;
          youtube_url: string | null;
        };
        Insert: {
          amen_count?: number;
          attribution?: string | null;
          audio_mp3_url?: string | null;
          content_json?: Json | null;
          cover_image_url?: string | null;
          created_at?: string;
          created_by?: string | null;
          devotional_text: string;
          id?: string;
          is_published?: boolean;
          linked_hymn_number?: number | null;
          memory_verse?: string | null;
          preacher: string;
          scripture_reference?: string | null;
          segment_id?: string;
          sermon_date: string;
          slug: string;
          title: string;
          updated_at?: string;
          youtube_url?: string | null;
        };
        Update: {
          amen_count?: number;
          attribution?: string | null;
          audio_mp3_url?: string | null;
          content_json?: Json | null;
          cover_image_url?: string | null;
          created_at?: string;
          created_by?: string | null;
          devotional_text?: string;
          id?: string;
          is_published?: boolean;
          linked_hymn_number?: number | null;
          memory_verse?: string | null;
          preacher?: string;
          scripture_reference?: string | null;
          segment_id?: string;
          sermon_date?: string;
          slug?: string;
          title?: string;
          updated_at?: string;
          youtube_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "sermons_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "admin_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sermons_linked_hymn_number_fkey";
            columns: ["linked_hymn_number"];
            isOneToOne: false;
            referencedRelation: "hymns";
            referencedColumns: ["hymn_number"];
          },
          {
            foreignKeyName: "sermons_segment_id_fkey";
            columns: ["segment_id"];
            isOneToOne: false;
            referencedRelation: "word_segments";
            referencedColumns: ["id"];
          },
        ];
      };
      word_segments: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          is_active: boolean;
          is_system: boolean;
          name: string;
          short_label: string;
          slug: string;
          sort_order: number;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          is_system?: boolean;
          name: string;
          short_label: string;
          slug: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          is_system?: boolean;
          name?: string;
          short_label?: string;
          slug?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      testimonies: {
        Row: {
          amen_count: number;
          audio_duration_seconds: number | null;
          audio_mime_type: string | null;
          audio_public_consent: boolean;
          audio_size_bytes: number | null;
          audio_storage_path: string | null;
          author_email: string | null;
          author_name: string;
          author_phone: string | null;
          body: string | null;
          category: string;
          consent_publish_online: boolean;
          consent_read_in_service: boolean;
          created_at: string;
          id: string;
          is_anonymous: boolean;
          is_read_in_service: boolean;
          pulpit_summary: string | null;
          read_in_service_at: string | null;
          status: string;
          submission_type: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          amen_count?: number;
          audio_duration_seconds?: number | null;
          audio_mime_type?: string | null;
          audio_public_consent?: boolean;
          audio_size_bytes?: number | null;
          audio_storage_path?: string | null;
          author_email?: string | null;
          author_name: string;
          author_phone?: string | null;
          body?: string | null;
          category: string;
          consent_publish_online?: boolean;
          consent_read_in_service?: boolean;
          created_at?: string;
          id?: string;
          is_anonymous?: boolean;
          is_read_in_service?: boolean;
          pulpit_summary?: string | null;
          read_in_service_at?: string | null;
          status?: string;
          submission_type?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          amen_count?: number;
          audio_duration_seconds?: number | null;
          audio_mime_type?: string | null;
          audio_public_consent?: boolean;
          audio_size_bytes?: number | null;
          audio_storage_path?: string | null;
          author_email?: string | null;
          author_name?: string;
          author_phone?: string | null;
          body?: string | null;
          category?: string;
          consent_publish_online?: boolean;
          consent_read_in_service?: boolean;
          created_at?: string;
          id?: string;
          is_anonymous?: boolean;
          is_read_in_service?: boolean;
          pulpit_summary?: string | null;
          read_in_service_at?: string | null;
          status?: string;
          submission_type?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      check_rate_limit: {
        Args: {
          p_bucket: string;
          p_ip_hash: string;
          p_limit?: number;
          p_window_seconds?: number;
        };
        Returns: boolean;
      };
      get_public_testimonies: {
        Args: { p_limit?: number; p_offset?: number };
        Returns: {
          amen_count: number;
          audio_duration_seconds: number | null;
          body: string | null;
          category: string;
          created_at: string;
          display_name: string;
          has_public_audio: boolean;
          id: string;
          pulpit_summary: string | null;
          submission_type: string;
          title: string;
        }[];
      };
      is_active_admin: { Args: never; Returns: boolean };
      is_super_admin: { Args: never; Returns: boolean };
      reorder_word_segment: {
        Args: { p_direction: string; p_segment_id: string };
        Returns: undefined;
      };
      toggle_amen_reaction: {
        Args: {
          p_target_id: string;
          p_target_type: string;
          p_voter_hash: string;
        };
        Returns: {
          amen_count: number;
          found: boolean;
          reacted: boolean;
        }[];
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;

export type AdminProfile = Tables<"admin_profiles">;
export type Sermon = Tables<"sermons">;
export type WordSegment = Tables<"word_segments">;
export type SermonWithSegment = Sermon & {
  word_segments: Pick<
    WordSegment,
    "id" | "slug" | "name" | "short_label" | "is_active"
  > | null;
};
export type EventItem = Tables<"events">;
export type GalleryItem = Tables<"gallery_items">;
export type Testimony = Tables<"testimonies">;
export interface AdminTestimonyRow extends Testimony {
  signed_audio_url: string | null;
}
export interface TestimonyAudioStorageSummary {
  activeFileCount: number;
  totalBytes: number;
  orphanCountOver24h: number;
  orphanBytesOver24h: number;
  isPartial: boolean;
  storageUnavailable?: boolean;
}
export type PublicTestimony =
  Database["public"]["Functions"]["get_public_testimonies"]["Returns"][number];
export type PrayerRequest = Tables<"prayer_requests">;
export type ContactMessage = Tables<"contact_messages">;
export type HymnRow = Tables<"hymns">;
export type LiveProjectionStateRow = Tables<"live_projection_state">;
export type PushNotificationLog = Tables<"push_notification_logs">;
export type PushNotificationLogWithAdmin = PushNotificationLog & {
  admin_profiles: Pick<AdminProfile, "full_name"> | null;
};
export type FirstTimer = Tables<"first_timers">;
export type FirstTimerWithHandler = FirstTimer & {
  admin_profiles: Pick<AdminProfile, "full_name"> | null;
};

export interface HymnStanza {
  number: number;
  lines: string[];
}

export interface HymnPickerOption {
  hymn_number: number;
  title_en: string;
  title_yo: string | null;
  is_published?: boolean;
}

export interface LinkedHymnSummary {
  hymn_number: number;
  title_en: string;
  title_yo: string | null;
  author: string | null;
  first_line: string | null;
}

export interface HymnPublicRecord {
  id: string;
  hymn_number: number;
  category: string | null;
  author: string | null;
  tune: string | null;
  title_en: string;
  stanzas_en: HymnStanza[];
  chorus_en: string[] | null;
  title_yo: string | null;
  stanzas_yo: HymnStanza[] | null;
  chorus_yo: string[] | null;
  is_published: boolean;
  updated_at: string;
}

export type ProjectionMode = "fullscreen" | "lower_third" | "logo" | "blank";
export type ProjectionLanguage = "en" | "yo";
export type SlideType =
  | "title"
  | "stanza"
  | "chorus"
  | "notice"
  | "custom"
  | "video"
  | "anthem";
export type QrOverlayType = "none" | "hymns" | "give" | "testimonies" | "welcome";
export type FontScale = "normal" | "large" | "xlarge" | "xxlarge";

export type CustomSlideChromeStyle =
  | "branded_header"
  | "clean_banner"
  | "image_only";

export type CustomSlideBackgroundPreset =
  | "navy_classic"
  | "royal_gold"
  | "worship_violet"
  | "dawn_amber"
  | "charcoal_dark";

export type CustomSlideImageFit = "contain" | "cover";
export type CustomSlideImageBackdrop = "ambient_blur" | "preset" | "black";

export type VideoPlaybackStatus = "idle" | "playing" | "paused";

export interface CustomSlide {
  id: string;
  kicker: string | null;
  heading: string | null;
  body: string | null;
  footer_badge: string | null;
  chrome_style: CustomSlideChromeStyle;
  background_preset: CustomSlideBackgroundPreset;
  background_image_url: string | null;
  background_storage_path: string | null;
  scrim_opacity: number;
  image_fit?: CustomSlideImageFit;
  image_backdrop?: CustomSlideImageBackdrop;
}

export interface VideoAnnouncement {
  url: string;
  storage_path: string;
  title: string;
  size_bytes: number;
  uploaded_at: string;
  playback_status: VideoPlaybackStatus;
  seek_time: number;
  command_seq: number;
  muted: boolean;
}

export interface CustomNotice {
  heading: string;
  body: string;
  reference?: string | null;
}

export interface LiveProjectionSnapshot {
  id: number;
  mode: ProjectionMode;
  active_hymn_number: number | null;
  language: ProjectionLanguage;
  slide_type: SlideType;
  stanza_index: number;
  custom_notice: CustomNotice | null;
  custom_slides: CustomSlide[];
  active_custom_slide_id: string | null;
  video_announcement: VideoAnnouncement | null;
  qr_overlay: QrOverlayType;
  font_scale: FontScale;
  queue: number[];
  revision: number;
  updated_at: string;
}
