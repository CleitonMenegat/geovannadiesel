export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      appointments: {
        Row: {
          confirmation_token: string
          convenio_id: string | null
          created_at: string
          created_by: string | null
          duration_minutes: number
          google_event_id: string | null
          id: string
          notes: string | null
          patient_id: string
          scheduled_at: string
          service_type_id: string | null
          status: Database["public"]["Enums"]["appointment_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          confirmation_token?: string
          convenio_id?: string | null
          created_at?: string
          created_by?: string | null
          duration_minutes?: number
          google_event_id?: string | null
          id?: string
          notes?: string | null
          patient_id: string
          scheduled_at: string
          service_type_id?: string | null
          status?: Database["public"]["Enums"]["appointment_status"]
          updated_at?: string
        }
        Update: {
          confirmation_token?: string
          convenio_id?: string | null
          created_at?: string
          created_by?: string | null
          duration_minutes?: number
          google_event_id?: string | null
          id?: string
          notes?: string | null
          patient_id?: string
          scheduled_at?: string
          service_type_id?: string | null
          status?: Database["public"]["Enums"]["appointment_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_convenio_id_fkey"
            columns: ["convenio_id"]
            isOneToOne: false
            referencedRelation: "convenios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients_searchable"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_service_type_id_fkey"
            columns: ["service_type_id"]
            isOneToOne: false
            referencedRelation: "service_types"
            referencedColumns: ["id"]
          },
        ]
      }
      clinic_settings: {
        Row: {
          confirmation_base_url: string | null
          default_template_id: string | null
          gmail_access_token: string | null
          gmail_client_id: string | null
          gmail_client_secret: string | null
          gmail_connected: boolean
          gmail_email: string | null
          gmail_refresh_token: string | null
          gmail_token_expires_at: string | null
          google_calendar_enabled: boolean
          google_calendar_id: string | null
          google_contacts_calendar_id: string | null
          id: string
          nome_clinica: string
          telefone: string | null
          updated_at: string
          whatsapp_api_key: string | null
          whatsapp_api_url: string | null
          whatsapp_session: string | null
        }
        ComputedFields: never
        Insert: {
          confirmation_base_url?: string | null
          default_template_id?: string | null
          gmail_access_token?: string | null
          gmail_client_id?: string | null
          gmail_client_secret?: string | null
          gmail_connected?: boolean
          gmail_email?: string | null
          gmail_refresh_token?: string | null
          gmail_token_expires_at?: string | null
          google_calendar_enabled?: boolean
          google_calendar_id?: string | null
          google_contacts_calendar_id?: string | null
          id?: string
          nome_clinica?: string
          telefone?: string | null
          updated_at?: string
          whatsapp_api_key?: string | null
          whatsapp_api_url?: string | null
          whatsapp_session?: string | null
        }
        Update: {
          confirmation_base_url?: string | null
          default_template_id?: string | null
          gmail_access_token?: string | null
          gmail_client_id?: string | null
          gmail_client_secret?: string | null
          gmail_connected?: boolean
          gmail_email?: string | null
          gmail_refresh_token?: string | null
          gmail_token_expires_at?: string | null
          google_calendar_enabled?: boolean
          google_calendar_id?: string | null
          google_contacts_calendar_id?: string | null
          id?: string
          nome_clinica?: string
          telefone?: string | null
          updated_at?: string
          whatsapp_api_key?: string | null
          whatsapp_api_url?: string | null
          whatsapp_session?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clinic_settings_default_template_id_fkey"
            columns: ["default_template_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      convenios: {
        Row: {
          ativo: boolean
          created_at: string
          id: string
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      patients: {
        Row: {
          convenio_id: string | null
          created_at: string
          data_nascimento: string | null
          email: string | null
          id: string
          nome: string
          observacoes: string | null
          telefone: string | null
          telefone_2: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          convenio_id?: string | null
          created_at?: string
          data_nascimento?: string | null
          email?: string | null
          id?: string
          nome: string
          observacoes?: string | null
          telefone?: string | null
          telefone_2?: string | null
          updated_at?: string
        }
        Update: {
          convenio_id?: string | null
          created_at?: string
          data_nascimento?: string | null
          email?: string | null
          id?: string
          nome?: string
          observacoes?: string | null
          telefone?: string | null
          telefone_2?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "patients_convenio_id_fkey"
            columns: ["convenio_id"]
            isOneToOne: false
            referencedRelation: "convenios"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          approved: boolean
          created_at: string
          full_name: string
          id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved?: boolean
          created_at?: string
          full_name?: string
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          approved?: boolean
          created_at?: string
          full_name?: string
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      service_types: {
        Row: {
          ativo: boolean
          created_at: string
          duracao_minutos: number
          id: string
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          duracao_minutos?: number
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          duracao_minutos?: number
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      whatsapp_sending_logs: {
        Row: {
          appointment_id: string
          created_at: string
          error_message: string | null
          id: string
          profile_id: string
          sent_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          appointment_id: string
          created_at?: string
          error_message?: string | null
          id?: string
          profile_id: string
          sent_at?: string
          status: string
        }
        Update: {
          appointment_id?: string
          created_at?: string
          error_message?: string | null
          id?: string
          profile_id?: string
          sent_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_sending_logs_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_sending_logs_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_sending_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_sending_profiles: {
        Row: {
          ativo: boolean
          convenio_id: string | null
          created_at: string
          dias_antes: number
          horario_disparo: string
          id: string
          nome: string
          service_type_id: string | null
          template_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          convenio_id?: string | null
          created_at?: string
          dias_antes?: number
          horario_disparo?: string
          id?: string
          nome: string
          service_type_id?: string | null
          template_id: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          convenio_id?: string | null
          created_at?: string
          dias_antes?: number
          horario_disparo?: string
          id?: string
          nome?: string
          service_type_id?: string | null
          template_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_sending_profiles_convenio_id_fkey"
            columns: ["convenio_id"]
            isOneToOne: false
            referencedRelation: "convenios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_sending_profiles_service_type_id_fkey"
            columns: ["service_type_id"]
            isOneToOne: false
            referencedRelation: "service_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_sending_profiles_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_templates: {
        Row: {
          corpo: string
          created_at: string
          id: string
          is_default: boolean
          nome: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          corpo: string
          created_at?: string
          id?: string
          is_default?: boolean
          nome: string
          tipo?: string
          updated_at?: string
        }
        Update: {
          corpo?: string
          created_at?: string
          id?: string
          is_default?: boolean
          nome?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      patients_searchable: {
        Row: {
          convenio_id: string | null
          created_at: string | null
          data_nascimento: string | null
          email: string | null
          id: string | null
          nome: string | null
          nome_unaccent: string | null
          observacoes: string | null
          telefone: string | null
          telefone_2: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          convenio_id?: string | null
          created_at?: string | null
          data_nascimento?: string | null
          email?: string | null
          id?: string | null
          nome?: string | null
          nome_unaccent?: never
          observacoes?: string | null
          telefone?: string | null
          telefone_2?: string | null
          updated_at?: string | null
        }
        Update: {
          convenio_id?: string | null
          created_at?: string | null
          data_nascimento?: string | null
          email?: string | null
          id?: string | null
          nome?: string | null
          nome_unaccent?: never
          observacoes?: string | null
          telefone?: string | null
          telefone_2?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patients_convenio_id_fkey"
            columns: ["convenio_id"]
            isOneToOne: false
            referencedRelation: "convenios"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      cleanup_old_whatsapp_logs: { Args: { dias: number }; Returns: number }
      confirm_appointment: {
        Args: { _token: string }
        Returns: {
          id: string
          patient_name: string
          scheduled_at: string
          service_name: string
          status: Database["public"]["Enums"]["appointment_status"]
        }[]
      }
      count_old_whatsapp_logs: { Args: { dias: number }; Returns: number }
      get_appointment_by_token: {
        Args: { _token: string }
        Returns: {
          id: string
          patient_name: string
          scheduled_at: string
          service_name: string
          status: Database["public"]["Enums"]["appointment_status"]
        }[]
      }
      get_clinic_public_settings: {
        Args: Record<PropertyKey, never>
        Returns: {
          confirmation_base_url: string
          nome_clinica: string
          telefone: string
        }[]
      }
      get_table_storage_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          row_estimate: number
          table_name: string
          total_bytes: number
          total_pretty: string
        }[]
      }
      get_whatsapp_log_growth: {
        Args: { meses?: number }
        Returns: {
          erro: number
          periodo: string
          sucesso: number
          total: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_approved_clinic_member: {
        Args: { _user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "receptionist"
      appointment_status:
        | "agendado"
        | "confirmado"
        | "cancelado"
        | "realizado"
        | "faltou"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "receptionist"],
      appointment_status: [
        "agendado",
        "confirmado",
        "cancelado",
        "realizado",
        "faltou",
      ],
    },
  },
} as const
