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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          metadata: Json | null
          role: string
          session_id: string
          tokens_used: number
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          metadata?: Json | null
          role: string
          session_id: string
          tokens_used?: number
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          role?: string
          session_id?: string
          tokens_used?: number
        }
        Relationships: [
          {
            foreignKeyName: "admin_chat_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "admin_chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_chat_sessions: {
        Row: {
          admin_id: string
          created_at: string
          id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_id: string
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
        }
        Update: {
          admin_id?: string
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      agent_catalog: {
        Row: {
          completion_criteria: string
          created_at: string
          description: string
          function: string
          id: string
          input_schema: NonNullable<Json>
          instructions: string
          is_active: boolean
          max_retries: number
          model: string
          name: string
          output_schema: NonNullable<Json>
          prompt_version: number
          safety_rules: string
          task_types: string[]
          tools_allowed: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completion_criteria?: string
          created_at?: string
          description: string
          function: string
          id: string
          input_schema?: NonNullable<Json>
          instructions: string
          is_active?: boolean
          max_retries?: number
          model?: string
          name: string
          output_schema?: NonNullable<Json>
          prompt_version?: number
          safety_rules?: string
          task_types?: string[]
          tools_allowed?: string[]
          updated_at?: string
        }
        Update: {
          completion_criteria?: string
          created_at?: string
          description?: string
          function?: string
          id?: string
          input_schema?: NonNullable<Json>
          instructions?: string
          is_active?: boolean
          max_retries?: number
          model?: string
          name?: string
          output_schema?: NonNullable<Json>
          prompt_version?: number
          safety_rules?: string
          task_types?: string[]
          tools_allowed?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      agent_instructions: {
        Row: {
          created_at: string
          description: string
          id: string
          instructions: string
          is_active: boolean
          license: string
          license_notice: string
          name: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          instructions: string
          is_active?: boolean
          license?: string
          license_notice?: string
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          instructions?: string
          is_active?: boolean
          license?: string
          license_notice?: string
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      agent_runs: {
        Row: {
          agent_slug: string
          created_at: string
          id: string
          input_preview: string | null
          output_text: string | null
          status: string
          tokens_used: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_slug: string
          created_at?: string
          id?: string
          input_preview?: string | null
          output_text?: string | null
          status?: string
          tokens_used?: number
          user_id: string
        }
        Update: {
          agent_slug?: string
          created_at?: string
          id?: string
          input_preview?: string | null
          output_text?: string | null
          status?: string
          tokens_used?: number
          user_id?: string
        }
        Relationships: []
      }
      album_delivery_attempts: {
        Row: {
          created_at: string
          id: string
          payment_id: string | null
          response: Json | null
          session_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payment_id?: string | null
          response?: Json | null
          session_id: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          payment_id?: string | null
          response?: Json | null
          session_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "album_delivery_attempts_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "album_delivery_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      album_delivery_photos: {
        Row: {
          attempt_id: string | null
          metadata: NonNullable<Json>
          ordinal: number
          scene_id: string
          session_id: string
          state: string
          storage_path: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempt_id?: string | null
          metadata?: NonNullable<Json>
          ordinal: number
          scene_id: string
          session_id: string
          state?: string
          storage_path?: string | null
          updated_at?: string
        }
        Update: {
          attempt_id?: string | null
          metadata?: NonNullable<Json>
          ordinal?: number
          scene_id?: string
          session_id?: string
          state?: string
          storage_path?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "album_delivery_photos_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "album_delivery_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      album_delivery_sessions: {
        Row: {
          catalog_album_id: string
          created_at: string
          id: string
          payment_id: string | null
          presentation: NonNullable<Json>
          reference_hash: string
          reference_path: string
          selection: NonNullable<Json>
          selection_hash: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          catalog_album_id: string
          created_at?: string
          id: string
          payment_id?: string | null
          presentation?: NonNullable<Json>
          reference_hash: string
          reference_path: string
          selection: NonNullable<Json>
          selection_hash: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          catalog_album_id?: string
          created_at?: string
          id?: string
          payment_id?: string | null
          presentation?: NonNullable<Json>
          reference_hash?: string
          reference_path?: string
          selection?: NonNullable<Json>
          selection_hash?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      api_keys_config: {
        Row: {
          category: string | null
          config_data: Json | null
          configured_by: string | null
          created_at: string
          description: string
          display_name: string
          environment: string | null
          error_message: string | null
          has_secret: boolean | null
          id: string
          is_configured: boolean
          last_sync_at: string | null
          last_test_message: string | null
          last_test_status: string | null
          last_tested_at: string | null
          provider: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          config_data?: Json | null
          configured_by?: string | null
          created_at?: string
          description: string
          display_name: string
          environment?: string | null
          error_message?: string | null
          has_secret?: boolean | null
          id: string
          is_configured?: boolean
          last_sync_at?: string | null
          last_test_message?: string | null
          last_test_status?: string | null
          last_tested_at?: string | null
          provider: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          config_data?: Json | null
          configured_by?: string | null
          created_at?: string
          description?: string
          display_name?: string
          environment?: string | null
          error_message?: string | null
          has_secret?: boolean | null
          id?: string
          is_configured?: boolean
          last_sync_at?: string | null
          last_test_message?: string | null
          last_test_status?: string | null
          last_tested_at?: string | null
          provider?: string
          updated_at?: string
        }
        Relationships: []
      }
      approvals: {
        Row: {
          action_type: string
          approved_by: string | null
          comment: string | null
          created_at: string
          execution_id: string
          id: string
          preview: string
          resolved_at: string | null
          status: string
          task_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          approved_by?: string | null
          comment?: string | null
          created_at?: string
          execution_id: string
          id?: string
          preview: string
          resolved_at?: string | null
          status?: string
          task_id?: string | null
          user_id?: string
        }
        Update: {
          action_type?: string
          approved_by?: string | null
          comment?: string | null
          created_at?: string
          execution_id?: string
          id?: string
          preview?: string
          resolved_at?: string | null
          status?: string
          task_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "approvals_execution_id_fkey"
            columns: ["execution_id"]
            isOneToOne: false
            referencedRelation: "squad_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "approvals_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "squad_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          created_at: string
          event_type: string
          execution_id: string | null
          id: string
          metadata: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_type: string
          execution_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          user_id?: string
        }
        Update: {
          created_at?: string
          event_type?: string
          execution_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_execution_id_fkey"
            columns: ["execution_id"]
            isOneToOne: false
            referencedRelation: "squad_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      automations: {
        Row: {
          action_config: Json | null
          action_type: string
          conditions: Json | null
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          last_executed_at: string | null
          max_frequency_hours: number
          name: string
          requires_approval: boolean
          total_executions: number
          total_failures: number
          total_successes: number
          trigger_config: Json | null
          trigger_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_config?: Json | null
          action_type?: string
          conditions?: Json | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          last_executed_at?: string | null
          max_frequency_hours?: number
          name: string
          requires_approval?: boolean
          total_executions?: number
          total_failures?: number
          total_successes?: number
          trigger_config?: Json | null
          trigger_type?: string
          updated_at?: string
        }
        Update: {
          action_config?: Json | null
          action_type?: string
          conditions?: Json | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          last_executed_at?: string | null
          max_frequency_hours?: number
          name?: string
          requires_approval?: boolean
          total_executions?: number
          total_failures?: number
          total_successes?: number
          trigger_config?: Json | null
          trigger_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      billing_ai_reservations: {
        Row: {
          actual_tokens: number
          created_at: string
          id: string
          kind: string
          preview_allowance: number
          profile_id: string
          reserved_tokens: number
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_tokens?: number
          created_at?: string
          id: string
          kind: string
          preview_allowance?: number
          profile_id: string
          reserved_tokens: number
          state?: string
          updated_at?: string
        }
        Update: {
          actual_tokens?: number
          created_at?: string
          id?: string
          kind?: string
          preview_allowance?: number
          profile_id?: string
          reserved_tokens?: number
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_ai_reservations_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "company_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_checkout_intents: {
        Row: {
          created_at: string
          grant_data: NonNullable<Json>
          id: string
          profile_id: string
          request_key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          grant_data: NonNullable<Json>
          id: string
          profile_id: string
          request_key: string
        }
        Update: {
          created_at?: string
          grant_data?: NonNullable<Json>
          id?: string
          profile_id?: string
          request_key?: string
        }
        Relationships: []
      }
      billing_credit_operations: {
        Row: {
          created_at: string
          detail: string
          event: string
          profile_id: string
          tokens_delta: number
          video_delta: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail: string
          event: string
          profile_id: string
          tokens_delta: number
          video_delta: number
        }
        Update: {
          created_at?: string
          detail?: string
          event?: string
          profile_id?: string
          tokens_delta?: number
          video_delta?: number
        }
        Relationships: []
      }
      billing_payment_records: {
        Row: {
          external_id: string
          provider: string
          record: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          external_id: string
          provider: string
          record: NonNullable<Json>
        }
        Update: {
          external_id?: string
          provider?: string
          record?: NonNullable<Json>
        }
        Relationships: []
      }
      billing_subscription_bindings: {
        Row: {
          event_at: number
          profile_id: string
          subscription_id: string
        }
        ComputedFields: never
        Insert: {
          event_at: number
          profile_id: string
          subscription_id: string
        }
        Update: {
          event_at?: number
          profile_id?: string
          subscription_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_subscription_bindings_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "company_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string | null
          custom_body: string | null
          custom_subject: string | null
          id: string
          name: string
          scheduled_at: string | null
          segment_filter: Json | null
          started_at: string | null
          status: string
          template_id: string | null
          total_delivered: number
          total_failed: number
          total_opened: number
          total_responded: number
          total_sent: number
          trigger_type: string | null
          trigger_value: string | null
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          custom_body?: string | null
          custom_subject?: string | null
          id?: string
          name: string
          scheduled_at?: string | null
          segment_filter?: Json | null
          started_at?: string | null
          status?: string
          template_id?: string | null
          total_delivered?: number
          total_failed?: number
          total_opened?: number
          total_responded?: number
          total_sent?: number
          trigger_type?: string | null
          trigger_value?: string | null
          type?: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          custom_body?: string | null
          custom_subject?: string | null
          id?: string
          name?: string
          scheduled_at?: string | null
          segment_filter?: Json | null
          started_at?: string | null
          status?: string
          template_id?: string | null
          total_delivered?: number
          total_failed?: number
          total_opened?: number
          total_responded?: number
          total_sent?: number
          trigger_type?: string | null
          trigger_value?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "message_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      company_onboarding_drafts: {
        Row: {
          company_name: string | null
          company_segment: string | null
          company_size: string | null
          company_website: string | null
          completed: boolean
          created_at: string
          full_name: string | null
          goals: string[]
          priority_problem: string | null
          step: number
          tools: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_name?: string | null
          company_segment?: string | null
          company_size?: string | null
          company_website?: string | null
          completed?: boolean
          created_at?: string
          full_name?: string | null
          goals?: string[]
          priority_problem?: string | null
          step?: number
          tools?: string[]
          updated_at?: string
          user_id?: string
        }
        Update: {
          company_name?: string | null
          company_segment?: string | null
          company_size?: string | null
          company_website?: string | null
          completed?: boolean
          created_at?: string
          full_name?: string | null
          goals?: string[]
          priority_problem?: string | null
          step?: number
          tools?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      company_profiles: {
        Row: {
          company_name: string
          company_segment: string
          company_size: string
          company_website: string | null
          created_at: string
          credits: number
          cycle_started_at: string
          full_name: string
          goals: string[]
          id: string
          onboarding_completed: boolean
          onboarding_step: number
          payment_customer_id: string | null
          payment_provider: string | null
          plan: string
          priority_problem: string | null
          role: string
          subscription_status: string
          tokens_limit: number
          tokens_reserved: number
          tokens_used: number
          tools: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_name: string
          company_segment: string
          company_size: string
          company_website?: string | null
          created_at?: string
          credits?: number
          cycle_started_at?: string
          full_name: string
          goals?: string[]
          id: string
          onboarding_completed?: boolean
          onboarding_step?: number
          payment_customer_id?: string | null
          payment_provider?: string | null
          plan?: string
          priority_problem?: string | null
          role?: string
          subscription_status?: string
          tokens_limit?: number
          tokens_reserved?: number
          tokens_used?: number
          tools?: string[]
          updated_at?: string
        }
        Update: {
          company_name?: string
          company_segment?: string
          company_size?: string
          company_website?: string | null
          created_at?: string
          credits?: number
          cycle_started_at?: string
          full_name?: string
          goals?: string[]
          id?: string
          onboarding_completed?: boolean
          onboarding_step?: number
          payment_customer_id?: string | null
          payment_provider?: string | null
          plan?: string
          priority_problem?: string | null
          role?: string
          subscription_status?: string
          tokens_limit?: number
          tokens_reserved?: number
          tokens_used?: number
          tools?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      credit_pricing: {
        Row: {
          id: string
          pricing: NonNullable<Json>
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          id: string
          pricing?: NonNullable<Json>
          updated_at?: string | null
        }
        Update: {
          id?: string
          pricing?: NonNullable<Json>
          updated_at?: string | null
        }
        Relationships: []
      }
      gpt_action_tokens: {
        Row: {
          created_at: string
          expires_at: string | null
          id: string
          is_revoked: boolean
          label: string
          last_used_at: string | null
          token_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string | null
          id?: string
          is_revoked?: boolean
          label?: string
          last_used_at?: string | null
          token_hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          id?: string
          is_revoked?: boolean
          label?: string
          last_used_at?: string | null
          token_hash?: string
          user_id?: string
        }
        Relationships: []
      }
      influencer_campaigns: {
        Row: {
          brief: NonNullable<Json>
          created_at: string
          draft_id: string
          error_message: string | null
          id: string
          plan: Json | null
          status: string
          tokens_used: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          brief?: NonNullable<Json>
          created_at?: string
          draft_id: string
          error_message?: string | null
          id?: string
          plan?: Json | null
          status?: string
          tokens_used?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          brief?: NonNullable<Json>
          created_at?: string
          draft_id?: string
          error_message?: string | null
          id?: string
          plan?: Json | null
          status?: string
          tokens_used?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "influencer_campaigns_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "influencer_drafts"
            referencedColumns: ["id"]
          },
        ]
      }
      influencer_drafts: {
        Row: {
          created_at: string
          current_step: number
          id: string
          influencer: NonNullable<Json>
          product: NonNullable<Json>
          product_image_path: string | null
          reference_image_path: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_step?: number
          id?: string
          influencer?: NonNullable<Json>
          product?: NonNullable<Json>
          product_image_path?: string | null
          reference_image_path?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          current_step?: number
          id?: string
          influencer?: NonNullable<Json>
          product?: NonNullable<Json>
          product_image_path?: string | null
          reference_image_path?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      legal_acceptances: {
        Row: {
          accepted_at: string
          privacy_version: string
          terms_version: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          privacy_version: string
          terms_version: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          privacy_version?: string
          terms_version?: string
          user_id?: string
        }
        Relationships: []
      }
      message_templates: {
        Row: {
          body: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          subject: string
          type: string
          updated_at: string
          variables: string[]
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          subject?: string
          type?: string
          updated_at?: string
          variables?: string[]
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          subject?: string
          type?: string
          updated_at?: string
          variables?: string[]
        }
        Relationships: []
      }
      proposals: {
        Row: {
          client_company: string | null
          client_email: string | null
          client_name: string
          client_signature: Json | null
          created_at: string
          id: string
          investment_label: string | null
          payload: NonNullable<Json>
          share_token: string
          signed_at: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_company?: string | null
          client_email?: string | null
          client_name: string
          client_signature?: Json | null
          created_at?: string
          id: string
          investment_label?: string | null
          payload: NonNullable<Json>
          share_token: string
          signed_at?: string | null
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          client_company?: string | null
          client_email?: string | null
          client_name?: string
          client_signature?: Json | null
          created_at?: string
          id?: string
          investment_label?: string | null
          payload?: NonNullable<Json>
          share_token?: string
          signed_at?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reels_activities: {
        Row: {
          created_at: string
          id: string
          member_name: string
          project_id: string | null
          result: string
          status: string
          task: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          member_name: string
          project_id?: string | null
          result?: string
          status?: string
          task: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          member_name?: string
          project_id?: string | null
          result?: string
          status?: string
          task?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reels_activities_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "reels_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      reels_approvals: {
        Row: {
          comment: string
          created_at: string
          id: string
          member_name: string
          new_status: string
          previous_status: string
          project_id: string
          quality: NonNullable<Json>
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          comment?: string
          created_at?: string
          id?: string
          member_name?: string
          new_status: string
          previous_status: string
          project_id: string
          quality?: NonNullable<Json>
          user_id: string
          version: number
        }
        Update: {
          comment?: string
          created_at?: string
          id?: string
          member_name?: string
          new_status?: string
          previous_status?: string
          project_id?: string
          quality?: NonNullable<Json>
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "reels_approvals_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "reels_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      reels_assets: {
        Row: {
          created_at: string
          file_name: string
          id: string
          kind: string
          metadata: NonNullable<Json>
          mime_type: string
          path: string
          project_id: string | null
          size_bytes: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          id?: string
          kind: string
          metadata?: NonNullable<Json>
          mime_type: string
          path: string
          project_id?: string | null
          size_bytes?: number
          user_id: string
        }
        Update: {
          created_at?: string
          file_name?: string
          id?: string
          kind?: string
          metadata?: NonNullable<Json>
          mime_type?: string
          path?: string
          project_id?: string | null
          size_bytes?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reels_assets_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "reels_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      reels_brand_kits: {
        Row: {
          auto_apply: boolean
          brand_name: string
          colors: NonNullable<Json>
          created_at: string
          default_cta: string
          font_family: string
          instagram_handle: string
          logo_path: string | null
          signature_margin: number
          signature_opacity: number
          signature_path: string | null
          signature_position: string
          signature_size: number
          signature_text: string
          slogan: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auto_apply?: boolean
          brand_name?: string
          colors?: NonNullable<Json>
          created_at?: string
          default_cta?: string
          font_family?: string
          instagram_handle?: string
          logo_path?: string | null
          signature_margin?: number
          signature_opacity?: number
          signature_path?: string | null
          signature_position?: string
          signature_size?: number
          signature_text?: string
          slogan?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          auto_apply?: boolean
          brand_name?: string
          colors?: NonNullable<Json>
          created_at?: string
          default_cta?: string
          font_family?: string
          instagram_handle?: string
          logo_path?: string | null
          signature_margin?: number
          signature_opacity?: number
          signature_path?: string | null
          signature_position?: string
          signature_size?: number
          signature_text?: string
          slogan?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reels_projects: {
        Row: {
          brief: NonNullable<Json>
          caption: string
          content: NonNullable<Json>
          cover_path: string | null
          created_at: string
          design: NonNullable<Json>
          duration_seconds: number
          export_mime_type: string | null
          export_path: string | null
          hashtags: string[]
          id: string
          media: NonNullable<Json>
          quality: NonNullable<Json>
          selected_variation: number
          status: string
          template_id: string | null
          title: string
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          brief?: NonNullable<Json>
          caption?: string
          content?: NonNullable<Json>
          cover_path?: string | null
          created_at?: string
          design?: NonNullable<Json>
          duration_seconds?: number
          export_mime_type?: string | null
          export_path?: string | null
          hashtags?: string[]
          id?: string
          media?: NonNullable<Json>
          quality?: NonNullable<Json>
          selected_variation?: number
          status?: string
          template_id?: string | null
          title?: string
          updated_at?: string
          user_id: string
          version?: number
        }
        Update: {
          brief?: NonNullable<Json>
          caption?: string
          content?: NonNullable<Json>
          cover_path?: string | null
          created_at?: string
          design?: NonNullable<Json>
          duration_seconds?: number
          export_mime_type?: string | null
          export_path?: string | null
          hashtags?: string[]
          id?: string
          media?: NonNullable<Json>
          quality?: NonNullable<Json>
          selected_variation?: number
          status?: string
          template_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "reels_projects_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "reels_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      reels_references: {
        Row: {
          analysis: string
          comments_count: number
          created_at: string
          duration_seconds: number | null
          hook: string
          id: string
          likes_count: number
          notes: string
          profile_name: string
          rating: number
          reference_date: string | null
          status: string
          structure: string
          theme: string
          updated_at: string
          url: string
          user_id: string
          views_count: number
        }
        ComputedFields: never
        Insert: {
          analysis?: string
          comments_count?: number
          created_at?: string
          duration_seconds?: number | null
          hook?: string
          id?: string
          likes_count?: number
          notes?: string
          profile_name?: string
          rating?: number
          reference_date?: string | null
          status?: string
          structure?: string
          theme?: string
          updated_at?: string
          url: string
          user_id: string
          views_count?: number
        }
        Update: {
          analysis?: string
          comments_count?: number
          created_at?: string
          duration_seconds?: number | null
          hook?: string
          id?: string
          likes_count?: number
          notes?: string
          profile_name?: string
          rating?: number
          reference_date?: string | null
          status?: string
          structure?: string
          theme?: string
          updated_at?: string
          url?: string
          user_id?: string
          views_count?: number
        }
        Relationships: []
      }
      reels_templates: {
        Row: {
          category: string
          config: NonNullable<Json>
          created_at: string
          description: string
          duration_seconds: number
          id: string
          is_active: boolean
          name: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          config?: NonNullable<Json>
          created_at?: string
          description?: string
          duration_seconds?: number
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          category?: string
          config?: NonNullable<Json>
          created_at?: string
          description?: string
          duration_seconds?: number
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      squad_configs: {
        Row: {
          agents: string[]
          approval_required_for: string[]
          coming_soon: boolean
          config: NonNullable<Json>
          created_at: string
          description: string
          id: string
          integrations_required: string[]
          is_active: boolean
          limitations_notice: string
          limits: NonNullable<Json>
          name: string
          objective: string
          review_rules: string[]
          scope_notice: string
          tools: string[]
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          agents?: string[]
          approval_required_for?: string[]
          coming_soon?: boolean
          config?: NonNullable<Json>
          created_at?: string
          description: string
          id: string
          integrations_required?: string[]
          is_active?: boolean
          limitations_notice?: string
          limits?: NonNullable<Json>
          name: string
          objective: string
          review_rules?: string[]
          scope_notice?: string
          tools?: string[]
          updated_at?: string
          version?: number
        }
        Update: {
          agents?: string[]
          approval_required_for?: string[]
          coming_soon?: boolean
          config?: NonNullable<Json>
          created_at?: string
          description?: string
          id?: string
          integrations_required?: string[]
          is_active?: boolean
          limitations_notice?: string
          limits?: NonNullable<Json>
          name?: string
          objective?: string
          review_rules?: string[]
          scope_notice?: string
          tools?: string[]
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      squad_runs: {
        Row: {
          cancelled_at: string | null
          completed_at: string | null
          cost_estimate: number | null
          created_at: string
          current_step: string | null
          error_message: string | null
          final_output: string | null
          id: string
          plan: Json | null
          request_text: string
          squad_config_id: string | null
          status: string
          total_tokens: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          completed_at?: string | null
          cost_estimate?: number | null
          created_at?: string
          current_step?: string | null
          error_message?: string | null
          final_output?: string | null
          id?: string
          plan?: Json | null
          request_text: string
          squad_config_id?: string | null
          status?: string
          total_tokens?: number
          user_id?: string
        }
        Update: {
          cancelled_at?: string | null
          completed_at?: string | null
          cost_estimate?: number | null
          created_at?: string
          current_step?: string | null
          error_message?: string | null
          final_output?: string | null
          id?: string
          plan?: Json | null
          request_text?: string
          squad_config_id?: string | null
          status?: string
          total_tokens?: number
          user_id?: string
        }
        Relationships: []
      }
      squad_settings: {
        Row: {
          created_at: string | null
          id: string
          is_active: boolean
          sort_order: number
          squad_id: string
          squad_name: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          is_active?: boolean
          sort_order?: number
          squad_id: string
          squad_name: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_active?: boolean
          sort_order?: number
          squad_id?: string
          squad_name?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      squad_steps: {
        Row: {
          agent_id: string | null
          agent_name: string
          agent_slug: string
          attempts: number | null
          completed_at: string | null
          created_at: string
          id: string
          input_summary: string | null
          output_text: string | null
          squad_run_id: string
          status: string
          step_index: number
          task_id: string | null
          tokens_used: number
          tool_name: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          agent_name: string
          agent_slug: string
          attempts?: number | null
          completed_at?: string | null
          created_at?: string
          id?: string
          input_summary?: string | null
          output_text?: string | null
          squad_run_id: string
          status?: string
          step_index: number
          task_id?: string | null
          tokens_used?: number
          tool_name?: string | null
          user_id?: string
        }
        Update: {
          agent_id?: string | null
          agent_name?: string
          agent_slug?: string
          attempts?: number | null
          completed_at?: string | null
          created_at?: string
          id?: string
          input_summary?: string | null
          output_text?: string | null
          squad_run_id?: string
          status?: string
          step_index?: number
          task_id?: string | null
          tokens_used?: number
          tool_name?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "squad_steps_squad_run_id_fkey"
            columns: ["squad_run_id"]
            isOneToOne: false
            referencedRelation: "squad_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      squad_tasks: {
        Row: {
          agent_id: string
          agent_name: string
          attempts: number
          completed_at: string | null
          created_at: string
          dependencies: string[]
          description: string
          error: string | null
          execution_id: string
          id: string
          input_data: NonNullable<Json>
          output_data: string | null
          started_at: string | null
          status: string
          step_order: number
          task_type: string
          tokens_used: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          agent_name: string
          attempts?: number
          completed_at?: string | null
          created_at?: string
          dependencies?: string[]
          description: string
          error?: string | null
          execution_id: string
          id?: string
          input_data?: NonNullable<Json>
          output_data?: string | null
          started_at?: string | null
          status?: string
          step_order?: number
          task_type: string
          tokens_used?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          agent_id?: string
          agent_name?: string
          attempts?: number
          completed_at?: string | null
          created_at?: string
          dependencies?: string[]
          description?: string
          error?: string | null
          execution_id?: string
          id?: string
          input_data?: NonNullable<Json>
          output_data?: string | null
          started_at?: string | null
          status?: string
          step_order?: number
          task_type?: string
          tokens_used?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "squad_tasks_execution_id_fkey"
            columns: ["execution_id"]
            isOneToOne: false
            referencedRelation: "squad_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_events: {
        Row: {
          actor_id: string | null
          created_at: string
          detail: string | null
          event: string
          id: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          detail?: string | null
          event: string
          id?: string
          profile_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          detail?: string | null
          event?: string
          id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_events_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "company_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          created_at: string
          id: string
          message: string
          priority: string
          responded_at: string | null
          response: string | null
          status: string
          subject: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message: string
          priority?: string
          responded_at?: string | null
          response?: string | null
          status?: string
          subject: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          priority?: string
          responded_at?: string | null
          response?: string | null
          status?: string
          subject?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      system_events: {
        Row: {
          created_at: string
          detail: string | null
          event_type: string
          id: string
          message: string
          resolution_note: string | null
          resolved: boolean
          resolved_at: string | null
          resolved_by: string | null
          severity: string
          source: string
          source_detail: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string | null
          event_type: string
          id?: string
          message: string
          resolution_note?: string | null
          resolved?: boolean
          resolved_at?: string | null
          resolved_by?: string | null
          severity: string
          source: string
          source_detail?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          detail?: string | null
          event_type?: string
          id?: string
          message?: string
          resolution_note?: string | null
          resolved?: boolean
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
          source?: string
          source_detail?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      test_e2e_results: {
        Row: {
          created_at: string | null
          final_output: string | null
          id: string
          plan_summary: string | null
          routing: Json | null
          run_id: string | null
          squad_id: string | null
          squad_name: string | null
          steps: Json | null
          success: boolean | null
          task_count: number | null
          total_tokens: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          final_output?: string | null
          id?: string
          plan_summary?: string | null
          routing?: Json | null
          run_id?: string | null
          squad_id?: string | null
          squad_name?: string | null
          steps?: Json | null
          success?: boolean | null
          task_count?: number | null
          total_tokens?: number | null
        }
        Update: {
          created_at?: string | null
          final_output?: string | null
          id?: string
          plan_summary?: string | null
          routing?: Json | null
          run_id?: string | null
          squad_id?: string | null
          squad_name?: string | null
          steps?: Json | null
          success?: boolean | null
          task_count?: number | null
          total_tokens?: number | null
        }
        Relationships: []
      }
      token_reserve: {
        Row: {
          id: string
          total_tokens: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          total_tokens?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: string
          total_tokens?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      tool_calls: {
        Row: {
          approval_required: boolean
          approved_by: string | null
          completed_at: string | null
          created_at: string
          error: string | null
          execution_id: string
          id: string
          input_data: NonNullable<Json>
          output_data: Json | null
          status: string
          task_id: string | null
          tool_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approval_required?: boolean
          approved_by?: string | null
          completed_at?: string | null
          created_at?: string
          error?: string | null
          execution_id: string
          id?: string
          input_data?: NonNullable<Json>
          output_data?: Json | null
          status?: string
          task_id?: string | null
          tool_name: string
          user_id?: string
        }
        Update: {
          approval_required?: boolean
          approved_by?: string | null
          completed_at?: string | null
          created_at?: string
          error?: string | null
          execution_id?: string
          id?: string
          input_data?: NonNullable<Json>
          output_data?: Json | null
          status?: string
          task_id?: string | null
          tool_name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tool_calls_execution_id_fkey"
            columns: ["execution_id"]
            isOneToOne: false
            referencedRelation: "squad_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tool_calls_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "squad_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      trial_entitlements: {
        Row: {
          benefit_key: string
          granted_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          benefit_key: string
          granted_at?: string
          user_id: string
        }
        Update: {
          benefit_key?: string
          granted_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_integrations: {
        Row: {
          category: string
          connected_at: string | null
          created_at: string | null
          display_name: string | null
          id: string
          last_sync_at: string | null
          metadata: Json | null
          provider: string
          status: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          connected_at?: string | null
          created_at?: string | null
          display_name?: string | null
          id?: string
          last_sync_at?: string | null
          metadata?: Json | null
          provider: string
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          category?: string
          connected_at?: string | null
          created_at?: string | null
          display_name?: string | null
          id?: string
          last_sync_at?: string | null
          metadata?: Json | null
          provider?: string
          status?: string
          updated_at?: string | null
          user_id?: string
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
      user_squad_subscriptions: {
        Row: {
          canceled_at: string | null
          created_at: string | null
          current_period_end: string | null
          current_period_start: string | null
          id: string
          plan: string
          price_cents: number
          squad_id: string
          squad_name: string
          status: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          canceled_at?: string | null
          created_at?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          plan?: string
          price_cents?: number
          squad_id: string
          squad_name: string
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          canceled_at?: string | null
          created_at?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          plan?: string
          price_cents?: number
          squad_id?: string
          squad_name?: string
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      video_generations: {
        Row: {
          campaign_id: string | null
          created_at: string | null
          credits_cost: number
          duration_seconds: number
          error_message: string | null
          id: string
          provider_operation: string | null
          status: string
          updated_at: string | null
          user_id: string
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_id?: string | null
          created_at?: string | null
          credits_cost?: number
          duration_seconds: number
          error_message?: string | null
          id?: string
          provider_operation?: string | null
          status?: string
          updated_at?: string | null
          user_id?: string
          video_url?: string | null
        }
        Update: {
          campaign_id?: string | null
          created_at?: string | null
          credits_cost?: number
          duration_seconds?: number
          error_message?: string | null
          id?: string
          provider_operation?: string | null
          status?: string
          updated_at?: string | null
          user_id?: string
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "video_generations_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "influencer_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_connections: {
        Row: {
          allowed_numbers: string[]
          connected_at: string | null
          created_at: string
          id: string
          instance_name: string
          last_checked_at: string | null
          last_error: string | null
          metadata: NonNullable<Json>
          phone_number: string | null
          provider: string
          reply_mode: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allowed_numbers?: string[]
          connected_at?: string | null
          created_at?: string
          id?: string
          instance_name: string
          last_checked_at?: string | null
          last_error?: string | null
          metadata?: NonNullable<Json>
          phone_number?: string | null
          provider?: string
          reply_mode?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          allowed_numbers?: string[]
          connected_at?: string | null
          created_at?: string
          id?: string
          instance_name?: string
          last_checked_at?: string | null
          last_error?: string | null
          metadata?: NonNullable<Json>
          phone_number?: string | null
          provider?: string
          reply_mode?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      whatsapp_messages: {
        Row: {
          agent_name: string | null
          attempts: number
          body: string | null
          created_at: string
          direction: string
          error: string | null
          from_me: boolean
          id: string
          instance_name: string
          message_id: string
          message_type: string | null
          payload: Json | null
          processed_at: string | null
          remote_jid: string
          reply_to: string | null
          status: string
          tokens_used: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_name?: string | null
          attempts?: number
          body?: string | null
          created_at?: string
          direction: string
          error?: string | null
          from_me?: boolean
          id?: string
          instance_name: string
          message_id: string
          message_type?: string | null
          payload?: Json | null
          processed_at?: string | null
          remote_jid: string
          reply_to?: string | null
          status?: string
          tokens_used?: number
          user_id: string
        }
        Update: {
          agent_name?: string | null
          attempts?: number
          body?: string | null
          created_at?: string
          direction?: string
          error?: string | null
          from_me?: boolean
          id?: string
          instance_name?: string
          message_id?: string
          message_type?: string | null
          payload?: Json | null
          processed_at?: string | null
          remote_jid?: string
          reply_to?: string | null
          status?: string
          tokens_used?: number
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_get_daily_token_usage: { Args: { p_days?: number }; Returns: Json }
      admin_get_token_overview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_set_token_reserve: { Args: { p_total: number }; Returns: undefined }
      album_delivery_checkout: {
        Args: { p_session: string; p_user: string }
        Returns: Json
      }
      album_delivery_claim: {
        Args: {
          p_reference_hash: string
          p_scene: string
          p_session: string
          p_user: string
        }
        Returns: Json
      }
      album_delivery_confirm: {
        Args: { p_receipt: Json; p_session: string; p_user: string }
        Returns: Json
      }
      album_delivery_create: {
        Args: {
          p_catalog: string
          p_id: string
          p_presentation: Json
          p_reference_hash: string
          p_reference_path: string
          p_selection: Json
          p_selection_hash: string
          p_user: string
        }
        Returns: Json
      }
      album_delivery_finish: {
        Args: {
          p_attempt: string
          p_failed?: boolean
          p_metadata: Json
          p_path: string
          p_scene: string
          p_session: string
          p_user: string
        }
        Returns: Json
      }
      billing_apply_delta: {
        Args: {
          p_activate?: boolean
          p_actor: string
          p_credits?: number
          p_customer?: string
          p_detail: string
          p_event: string
          p_event_at?: number
          p_plan?: string
          p_provider?: string
          p_status?: string
          p_subscription?: string
          p_tokens?: number
          p_user: string
        }
        Returns: Json
      }
      billing_fail_album_video: {
        Args: { p_error: string; p_job: string; p_user: string }
        Returns: Json
      }
      billing_finish_ai: {
        Args: {
          p_action: string
          p_actual?: number
          p_reservation: string
          p_user: string
        }
        Returns: Json
      }
      billing_reserve_ai: {
        Args: {
          p_kind: string
          p_reservation: string
          p_tokens: number
          p_user: string
        }
        Returns: Json
      }
      billing_upsert_payment: {
        Args: { p_external_id: string; p_provider: string; p_record: Json }
        Returns: Json
      }
      clear_integration_config: { Args: { p_id: string }; Returns: undefined }
      create_custom_squad: {
        Args: {
          p_agents: string[]
          p_description: string
          p_name: string
          p_objective: string
        }
        Returns: string
      }
      debit_credits: {
        Args: { p_amount: number; p_user_id: string }
        Returns: boolean
      }
      demote_from_admin: { Args: { p_profile: string }; Returns: undefined }
      fail_video_generation_and_refund: {
        Args: { p_error_message: string; p_generation_id: string }
        Returns: boolean
      }
      finalize_agent_tokens: {
        Args: { p_actual: number; p_reserved: number; p_user_id: string }
        Returns: number
      }
      get_admin_audit_events: {
        Args: Record<PropertyKey, never>
        Returns: {
          actor_id: string
          created_at: string
          detail: string
          event: string
          id: string
          profile_id: string
        }[]
      }
      get_admin_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_name: string
          company_segment: string
          company_size: string
          company_website: string
          created_at: string
          full_name: string
          id: string
          payment_customer_id: string
          payment_provider: string
          plan: string
          role: string
          subscription_status: string
          tokens_limit: number
          tokens_used: number
        }[]
      }
      get_admin_support_tickets: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_name: string
          created_at: string
          full_name: string
          id: string
          message: string
          priority: string
          responded_at: string
          response: string
          status: string
          subject: string
          updated_at: string
          user_id: string
        }[]
      }
      get_proposal_by_share_token: {
        Args: { p_token: string }
        Returns: {
          client_company: string | null
          client_email: string | null
          client_name: string
          client_signature: Json | null
          created_at: string
          id: string
          investment_label: string | null
          payload: NonNullable<Json>
          share_token: string
          signed_at: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "proposals"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      grant_purchase_tokens: {
        Args: { p_profile: string; p_reference: string; p_tokens: number }
        Returns: number
      }
      grant_squad: {
        Args: {
          p_plan?: string
          p_price_cents?: number
          p_profile: string
          p_squad_id: string
        }
        Returns: undefined
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_token_usage: {
        Args: { p_tokens: number; p_user_id: string }
        Returns: undefined
      }
      plan_token_allowance: { Args: { p_plan: string }; Returns: number }
      promote_to_admin: { Args: { p_profile: string }; Returns: undefined }
      record_legal_acceptance: {
        Args: { p_privacy_version: string; p_terms_version: string }
        Returns: string
      }
      refund_credits: {
        Args: { p_amount: number; p_user_id: string }
        Returns: undefined
      }
      release_agent_tokens: {
        Args: { p_reserved: number; p_user_id: string }
        Returns: number
      }
      renew_token_cycles: { Args: Record<PropertyKey, never>; Returns: number }
      reserve_agent_tokens: {
        Args: { p_tokens: number; p_user_id: string }
        Returns: number
      }
      resolve_system_event: {
        Args: { p_event_id: string; p_resolution_note?: string }
        Returns: boolean
      }
      respond_support_ticket: {
        Args: { p_response: string; p_status: string; p_ticket: string }
        Returns: undefined
      }
      revoke_squad: {
        Args: { p_profile: string; p_squad_id: string }
        Returns: undefined
      }
      save_integration_config: {
        Args: {
          p_config_data: Json
          p_environment: string
          p_has_secret: boolean
          p_id: string
        }
        Returns: undefined
      }
      set_account_plan: {
        Args: { p_plan: string; p_profile: string }
        Returns: undefined
      }
      set_api_key_configured: {
        Args: { p_id: string; p_is_configured: boolean }
        Returns: undefined
      }
      set_payment_provider: {
        Args: {
          p_customer_id?: string
          p_profile: string
          p_provider: string
          p_subscription_status?: string
        }
        Returns: undefined
      }
      sign_proposal_by_share_token: {
        Args: { p_signature: Json; p_token: string }
        Returns: {
          client_company: string | null
          client_email: string | null
          client_name: string
          client_signature: Json | null
          created_at: string
          id: string
          investment_label: string | null
          payload: NonNullable<Json>
          share_token: string
          signed_at: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "proposals"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      start_team_trial: {
        Args: { p_squad_id: string; p_squad_name: string }
        Returns: undefined
      }
      start_video_generation: {
        Args: {
          p_campaign_id: string
          p_credits_cost: number
          p_duration_seconds: number
          p_user_id: string
        }
        Returns: string
      }
      toggle_agent_active: {
        Args: { p_active: boolean; p_slug: string }
        Returns: undefined
      }
      toggle_squad_active: {
        Args: { p_active: boolean; p_squad_id: string }
        Returns: undefined
      }
      update_integration_test_result: {
        Args: { p_id: string; p_message: string; p_status: string }
        Returns: undefined
      }
      upsert_agent_instruction: {
        Args: {
          p_description: string
          p_instructions: string
          p_license?: string
          p_license_notice?: string
          p_name: string
          p_slug: string
        }
        Returns: string
      }
    }
    Enums: {
      app_role: "admin" | "member"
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
      app_role: ["admin", "member"],
    },
  },
} as const
