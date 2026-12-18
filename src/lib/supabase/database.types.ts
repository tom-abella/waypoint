
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "places": {
                  Row: {
                    "address": string,"category": string,"country_code": string | null,"created_at": string,"created_by": string | null,"google_maps_url": string | null,"google_place_id": string,"id": string,"lat": number | null,"lng": number | null,"name": string,"space_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string,"category"?: string,"country_code"?: string | null,"created_at"?: string,"created_by"?: string | null,"google_maps_url"?: string | null,"google_place_id": string,"id"?: string,"lat"?: number | null,"lng"?: number | null,"name": string,"space_id": string
                  }
                  Update: {
                    "address"?: string,"category"?: string,"country_code"?: string | null,"created_at"?: string,"created_by"?: string | null,"google_maps_url"?: string | null,"google_place_id"?: string,"id"?: string,"lat"?: number | null,"lng"?: number | null,"name"?: string,"space_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "places_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "spaces"
      referencedColumns: ["id"]
    }
                  ]
                },"plans": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"note": string | null,"place_id": string,"space_id": string,"status": Database["public"]['Enums']["plan_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string | null,"place_id": string,"space_id": string,"status"?: Database["public"]['Enums']["plan_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string | null,"place_id"?: string,"space_id"?: string,"status"?: Database["public"]['Enums']["plan_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "plans_place_id_space_id_fkey"
      columns: ["place_id","space_id"]
isOneToOne: false
      referencedRelation: "places"
      referencedColumns: ["id","space_id"]
    },{
      foreignKeyName: "plans_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "spaces"
      referencedColumns: ["id"]
    }
                  ]
                },"space_invites": {
                  Row: {
                    "code": string,"created_at": string,"created_by": string | null,"expires_at": string,"id": string,"revoked_at": string | null,"space_id": string,"used_at": string | null,"used_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string,"id"?: string,"revoked_at"?: string | null,"space_id": string,"used_at"?: string | null,"used_by"?: string | null
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string,"id"?: string,"revoked_at"?: string | null,"space_id"?: string,"used_at"?: string | null,"used_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "space_invites_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "spaces"
      referencedColumns: ["id"]
    }
                  ]
                },"space_members": {
                  Row: {
                    "display_name": string,"hide_partner_until_rated": boolean,"joined_at": string,"space_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "display_name": string,"hide_partner_until_rated"?: boolean,"joined_at"?: string,"space_id": string,"user_id": string
                  }
                  Update: {
                    "display_name"?: string,"hide_partner_until_rated"?: boolean,"joined_at"?: string,"space_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "space_members_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "spaces"
      referencedColumns: ["id"]
    }
                  ]
                },"spaces": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"kind": Database["public"]['Enums']["space_kind"],"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["space_kind"],"name": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["space_kind"],"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"tags": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"name": string,"space_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"name": string,"space_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"name"?: string,"space_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tags_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "spaces"
      referencedColumns: ["id"]
    }
                  ]
                },"visit_ratings": {
                  Row: {
                    "created_at": string,"note": string | null,"rating": number,"space_id": string,"updated_at": string,"user_id": string,"visit_id": string,"would_return": Database["public"]['Enums']["would_return"] | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"note"?: string | null,"rating": number,"space_id": string,"updated_at"?: string,"user_id"?: string,"visit_id": string,"would_return"?: Database["public"]['Enums']["would_return"] | null
                  }
                  Update: {
                    "created_at"?: string,"note"?: string | null,"rating"?: number,"space_id"?: string,"updated_at"?: string,"user_id"?: string,"visit_id"?: string,"would_return"?: Database["public"]['Enums']["would_return"] | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "visit_ratings_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "spaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visit_ratings_visit_id_space_id_fkey"
      columns: ["visit_id","space_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id","space_id"]
    }
                  ]
                },"visit_tags": {
                  Row: {
                    "space_id": string,"tag_id": string,"visit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "space_id": string,"tag_id": string,"visit_id": string
                  }
                  Update: {
                    "space_id"?: string,"tag_id"?: string,"visit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "visit_tags_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "spaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visit_tags_tag_id_space_id_fkey"
      columns: ["tag_id","space_id"]
isOneToOne: false
      referencedRelation: "tags"
      referencedColumns: ["id","space_id"]
    },{
      foreignKeyName: "visit_tags_visit_id_space_id_fkey"
      columns: ["visit_id","space_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id","space_id"]
    }
                  ]
                },"visits": {
                  Row: {
                    "added_by": string | null,"created_at": string,"hike_details": Json | null,"id": string,"place_id": string,"space_id": string,"visited_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string | null,"created_at"?: string,"hike_details"?: Json | null,"id"?: string,"place_id": string,"space_id": string,"visited_on"?: string
                  }
                  Update: {
                    "added_by"?: string | null,"created_at"?: string,"hike_details"?: Json | null,"id"?: string,"place_id"?: string,"space_id"?: string,"visited_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "visits_place_id_space_id_fkey"
      columns: ["place_id","space_id"]
isOneToOne: false
      referencedRelation: "places"
      referencedColumns: ["id","space_id"]
    },{
      foreignKeyName: "visits_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "spaces"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "space_stats": {
              Row: {
                "countries": number,"kind": Database["public"]['Enums']["space_kind"],"places": number,"space_id": string,"stops": number,"up_next": number,"worth_returning": number
              }
              Relationships: []
            }
          }
          Functions: {
            "create_space":
{ Args: { "p_display_name": string,"p_name": string }; Returns: string
                           },
"create_space_invite":
{ Args: { "p_space_id": string }; Returns: string
                           },
"my_stats":
{ Args: { "p_include_shared"?: boolean }; Returns: Json
                           },
"redeem_space_invite":
{ Args: { "p_code": string }; Returns: string
                           }
          }
          Enums: {
            "plan_status": "idea"|"planned"|"done","space_kind": "personal"|"shared","would_return": "yes"|"maybe"|"no"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "plan_status": ["idea", "planned", "done"],"space_kind": ["personal", "shared"],"would_return": ["yes", "maybe", "no"]
          }
        }
} as const
