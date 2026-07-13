alter table public.chat_sessions
add column if not exists description text not null default 'Conversación guardada.';
