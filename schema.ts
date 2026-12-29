import { pgTable, text, timestamp, integer, serial, jsonb, index } from "drizzle-orm/pg-core";

export const rooms = pgTable("rooms", {
  code: text("code").primaryKey(),
  state: jsonb("state").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const photos = pgTable(
  "photos",
  {
    id: serial("id").primaryKey(),
    roomCode: text("room_code").notNull(),
    album: text("album").notNull().default("Our Moments"),
    caption: text("caption").notNull().default(""),
    takenOn: text("taken_on").notNull().default(""),
    owner: text("owner").notNull().default("rishika"),
    mime: text("mime").notNull().default("image/jpeg"),
    width: integer("width").notNull().default(0),
    height: integer("height").notNull().default(0),
    data: text("data").notNull(),
    inFinale: integer("in_finale").notNull().default(1),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("photos_room_idx").on(t.roomCode)],
);

export const messages = pgTable(
  "messages",
  {
    id: serial("id").primaryKey(),
    roomCode: text("room_code").notNull(),
    sender: text("sender").notNull(),
    text: text("text").notNull(),
    ts: timestamp("ts").notNull().defaultNow(),
  },
  (t) => [index("messages_room_idx").on(t.roomCode)],
);
