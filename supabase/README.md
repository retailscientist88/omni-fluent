The `omni-fluent` Supabase project holds accounts, connections and online messages (kept 30 days).
Tables and rules were created by the migration `accounts_links_messages`; the `signup` function creates email accounts.
A person's own Google AI key can be kept with their account: encrypted in the Vault, reached only through `save_key` and `my_key`, and erased with the account (migration `smart_mode_key_in_account`).
Sentence counts (numbers only) are in `private.usage`; `owner_report` answers only accounts listed in `private.owners` (migration `owner_view_and_sentence_counts`).
