-- Initialisation de l'administrateur par défaut
-- Phrase BIP39 (12 mots): wrestle swap hotel glance mushroom husband chef need link gap planet cotton
-- ID calculé (SHA256 truncated 16): 743d6e62d8def878

INSERT IGNORE INTO admins (user_id, auth_type)
VALUES ('743d6e62d8def878', 'bip-39');