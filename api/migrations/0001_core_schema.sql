-- Migración inicial versionada. Solo para la base aislada aerocircuit_studio_test tras validar motor y alcance.
-- MariaDB 11.4 / InnoDB / utf8mb4. Forward-only, no seed or user-data import.
CREATE TABLE schema_migrations (
  version VARCHAR(128) NOT NULL,
  checksum_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  applied_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE component_definitions (
  component_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  code VARCHAR(191) NOT NULL,
  current_revision_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  row_version BIGINT UNSIGNED NOT NULL DEFAULT 1,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (component_id),
  UNIQUE KEY uq_component_code (code),
  KEY ix_component_current_revision (component_id,current_revision_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE component_revisions (
  revision_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  component_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  revision_number INT UNSIGNED NOT NULL,
  version_label VARCHAR(64) NOT NULL,
  lifecycle VARCHAR(32) NOT NULL,
  metadata_json JSON NOT NULL,
  source_backup_id VARCHAR(191) NULL,
  created_at DATETIME(6) NOT NULL,
  PRIMARY KEY (revision_id),
  UNIQUE KEY uq_component_revision_no (component_id,revision_number),
  UNIQUE KEY uq_component_revision_pair (component_id,revision_id),
  UNIQUE KEY uq_component_version (component_id,version_label),
  CONSTRAINT fk_revision_component FOREIGN KEY (component_id) REFERENCES component_definitions(component_id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE component_definitions
  ADD CONSTRAINT fk_component_current_revision FOREIGN KEY (component_id,current_revision_id) REFERENCES component_revisions(component_id,revision_id) ON UPDATE RESTRICT ON DELETE RESTRICT;

CREATE TABLE component_representations (
  representation_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  component_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  revision_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  symbol_level TINYINT UNSIGNED NOT NULL,
  variant_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  width DECIMAL(14,5) NOT NULL,
  height DECIMAL(14,5) NOT NULL,
  geometry_json JSON NOT NULL,
  geometry_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  PRIMARY KEY (representation_id),
  UNIQUE KEY uq_rep_revision_level_variant (revision_id,symbol_level,variant_id),
  UNIQUE KEY uq_rep_revision_id (revision_id,representation_id),
  CONSTRAINT ck_rep_level CHECK (symbol_level IN (1,2,3)),
  CONSTRAINT fk_rep_revision FOREIGN KEY (component_id,revision_id) REFERENCES component_revisions(component_id,revision_id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE component_terminals (
  revision_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  terminal_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  domain VARCHAR(64) NOT NULL,
  interface_id VARCHAR(191) NOT NULL,
  direction VARCHAR(32) NOT NULL,
  role_name VARCHAR(128) NOT NULL,
  properties_json JSON NOT NULL,
  PRIMARY KEY (revision_id,terminal_id),
  CONSTRAINT fk_terminal_revision FOREIGN KEY (revision_id) REFERENCES component_revisions(revision_id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE component_terminal_positions (
  revision_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  representation_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  terminal_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  x DECIMAL(14,5) NOT NULL,
  y DECIMAL(14,5) NOT NULL,
  PRIMARY KEY (representation_id,terminal_id),
  CONSTRAINT fk_terminal_position_terminal FOREIGN KEY (revision_id,terminal_id) REFERENCES component_terminals(revision_id,terminal_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_terminal_position_representation FOREIGN KEY (revision_id,representation_id) REFERENCES component_representations(revision_id,representation_id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE component_operational_states (
  revision_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  state_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  label VARCHAR(191) NOT NULL,
  state_kind VARCHAR(32) NOT NULL,
  is_initial BOOLEAN NOT NULL DEFAULT FALSE,
  state_json JSON NOT NULL,
  PRIMARY KEY (revision_id,state_id),
  CONSTRAINT fk_state_revision FOREIGN KEY (revision_id) REFERENCES component_revisions(revision_id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE component_state_transitions (
  revision_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  transition_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  from_state_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  to_state_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  transition_json JSON NOT NULL,
  PRIMARY KEY (revision_id,transition_id),
  CONSTRAINT fk_transition_from FOREIGN KEY (revision_id,from_state_id) REFERENCES component_operational_states(revision_id,state_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_transition_to FOREIGN KEY (revision_id,to_state_id) REFERENCES component_operational_states(revision_id,state_id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE libraries (
  library_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  name VARCHAR(191) NOT NULL,
  description TEXT NULL,
  status VARCHAR(32) NOT NULL,
  row_version BIGINT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (library_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE library_categories (
  category_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  library_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  parent_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  name VARCHAR(191) NOT NULL,
  sibling_key VARCHAR(191) GENERATED ALWAYS AS (COALESCE(parent_id,'')) STORED,
  normalized_name VARCHAR(191) GENERATED ALWAYS AS (LOWER(TRIM(name))) STORED,
  sort_order INT NOT NULL DEFAULT 0,
  row_version BIGINT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (category_id),
  UNIQUE KEY uq_category_library_id (library_id,category_id),
  UNIQUE KEY uq_category_sibling_name (library_id,sibling_key,normalized_name),
  CONSTRAINT fk_category_library FOREIGN KEY (library_id) REFERENCES libraries(library_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_category_parent_same_library FOREIGN KEY (library_id,parent_id) REFERENCES library_categories(library_id,category_id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE library_memberships (
  membership_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  component_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  library_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  category_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  category_key VARCHAR(191) GENERATED ALWAYS AS (COALESCE(category_id,'')) STORED,
  PRIMARY KEY (membership_id),
  UNIQUE KEY uq_membership (component_id,library_id,category_key),
  CONSTRAINT fk_membership_component FOREIGN KEY (component_id) REFERENCES component_definitions(component_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_membership_library FOREIGN KEY (library_id) REFERENCES libraries(library_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_membership_category_same_library FOREIGN KEY (library_id,category_id) REFERENCES library_categories(library_id,category_id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE projects (
  project_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  title VARCHAR(255) NOT NULL,
  row_version BIGINT UNSIGNED NOT NULL DEFAULT 1,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (project_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE schematic_documents (
  document_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  project_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  title VARCHAR(255) NOT NULL,
  schema_version INT UNSIGNED NOT NULL,
  document_status VARCHAR(16) NOT NULL DEFAULT 'draft',
  active_sheet_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  snapshot_json JSON NOT NULL,
  row_version BIGINT UNSIGNED NOT NULL DEFAULT 1,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (document_id),
  UNIQUE KEY uq_document_project_id (project_id,document_id),
  CONSTRAINT ck_document_status CHECK (document_status IN ('draft','saved')),
  CONSTRAINT fk_document_project FOREIGN KEY (project_id) REFERENCES projects(project_id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE schematic_sheets (
  sheet_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  document_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  sheet_name VARCHAR(255) NOT NULL,
  drawing_level TINYINT UNSIGNED NULL,
  page_width DECIMAL(14,5) NOT NULL,
  page_height DECIMAL(14,5) NOT NULL,
  graph_json JSON NOT NULL,
  row_version BIGINT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (sheet_id),
  UNIQUE KEY uq_sheet_document_id (document_id,sheet_id),
  CONSTRAINT ck_sheet_level CHECK (drawing_level IS NULL OR drawing_level IN (1,2,3)),
  CONSTRAINT fk_sheet_document FOREIGN KEY (document_id) REFERENCES schematic_documents(document_id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE schematic_documents
  ADD CONSTRAINT fk_document_active_sheet FOREIGN KEY (document_id,active_sheet_id) REFERENCES schematic_sheets(document_id,sheet_id) ON UPDATE RESTRICT ON DELETE RESTRICT;

CREATE TABLE schematic_document_ata (
  document_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  ata_code VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  PRIMARY KEY (document_id,ata_code),
  CONSTRAINT fk_document_ata FOREIGN KEY (document_id) REFERENCES schematic_documents(document_id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE component_instances (
  instance_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  sheet_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  component_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  revision_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  representation_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  tag VARCHAR(191) NOT NULL,
  transform_json JSON NOT NULL,
  property_overrides_json JSON NOT NULL,
  snapshot_json JSON NOT NULL,
  row_version BIGINT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (instance_id),
  UNIQUE KEY uq_instance_sheet (sheet_id,instance_id),
  UNIQUE KEY uq_instance_revision (instance_id,revision_id),
  CONSTRAINT fk_instance_sheet FOREIGN KEY (sheet_id) REFERENCES schematic_sheets(sheet_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_instance_revision FOREIGN KEY (component_id,revision_id) REFERENCES component_revisions(component_id,revision_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_instance_representation FOREIGN KEY (revision_id,representation_id) REFERENCES component_representations(revision_id,representation_id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE component_instance_terminals (
  instance_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  terminal_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  revision_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  port_snapshot_json JSON NOT NULL,
  PRIMARY KEY (instance_id,terminal_id),
  UNIQUE KEY uq_instance_terminal_revision (instance_id,terminal_id,revision_id),
  CONSTRAINT fk_instance_terminal_instance FOREIGN KEY (instance_id) REFERENCES component_instances(instance_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_instance_terminal_revision FOREIGN KEY (revision_id,terminal_id) REFERENCES component_terminals(revision_id,terminal_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_instance_terminal_revision_match FOREIGN KEY (instance_id,revision_id) REFERENCES component_instances(instance_id,revision_id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE junctions (
  junction_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  sheet_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  domain VARCHAR(64) NOT NULL,
  position_json JSON NOT NULL,
  PRIMARY KEY (junction_id),
  UNIQUE KEY uq_junction_sheet (sheet_id,junction_id),
  CONSTRAINT fk_junction_sheet FOREIGN KEY (sheet_id) REFERENCES schematic_sheets(sheet_id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE connection_instances (
  connection_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  sheet_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  domain VARCHAR(64) NOT NULL,
  interface_id VARCHAR(191) NOT NULL,
  geometry_json JSON NOT NULL,
  row_version BIGINT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (connection_id),
  UNIQUE KEY uq_connection_sheet (sheet_id,connection_id),
  CONSTRAINT fk_connection_sheet FOREIGN KEY (sheet_id) REFERENCES schematic_sheets(sheet_id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE connection_endpoints (
  connection_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  endpoint_order TINYINT UNSIGNED NOT NULL,
  sheet_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  instance_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  terminal_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  junction_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  PRIMARY KEY (connection_id,endpoint_order),
  CONSTRAINT ck_endpoint_target CHECK ((instance_id IS NOT NULL AND terminal_id IS NOT NULL AND junction_id IS NULL) OR (instance_id IS NULL AND terminal_id IS NULL AND junction_id IS NOT NULL)),
  CONSTRAINT fk_endpoint_connection FOREIGN KEY (sheet_id,connection_id) REFERENCES connection_instances(sheet_id,connection_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_endpoint_instance FOREIGN KEY (sheet_id,instance_id) REFERENCES component_instances(sheet_id,instance_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_endpoint_instance_terminal FOREIGN KEY (instance_id,terminal_id) REFERENCES component_instance_terminals(instance_id,terminal_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_endpoint_junction FOREIGN KEY (sheet_id,junction_id) REFERENCES junctions(sheet_id,junction_id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE document_references (
  reference_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  document_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  source_uri TEXT NULL,
  page_number INT UNSIGNED NULL,
  region VARCHAR(255) NULL,
  note TEXT NOT NULL,
  provenance_json JSON NOT NULL,
  PRIMARY KEY (reference_id),
  CONSTRAINT fk_reference_document FOREIGN KEY (document_id) REFERENCES schematic_documents(document_id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE change_history (
  history_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  aggregate_type VARCHAR(64) NOT NULL,
  aggregate_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  action VARCHAR(64) NOT NULL,
  actor_id VARCHAR(191) NULL,
  occurred_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  correlation_id VARCHAR(191) NULL,
  change_json JSON NOT NULL,
  PRIMARY KEY (history_id),
  KEY ix_history_aggregate (aggregate_type,aggregate_id,history_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE backup_records (
  backup_id VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  created_at DATETIME(6) NOT NULL,
  scope_name VARCHAR(64) NOT NULL,
  schema_version VARCHAR(128) NOT NULL,
  checksum_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  verified_at DATETIME(6) NULL,
  restore_tested_at DATETIME(6) NULL,
  metadata_json JSON NOT NULL,
  PRIMARY KEY (backup_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- No se insertan datos iniciales; esta migración solo declara el esquema relacional.

-- Prevent mutation of a published revision payload. Changes are append-only via a new revision.
CREATE TRIGGER trg_revision_immutable_update BEFORE UPDATE ON component_revisions FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Component revisions are immutable';
CREATE TRIGGER trg_revision_immutable_delete BEFORE DELETE ON component_revisions FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Component revisions are immutable';
CREATE TRIGGER trg_representation_immutable_update BEFORE UPDATE ON component_representations FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Component representations are immutable';
CREATE TRIGGER trg_representation_immutable_delete BEFORE DELETE ON component_representations FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Component representations are immutable';
CREATE TRIGGER trg_terminal_immutable_update BEFORE UPDATE ON component_terminals FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Component terminals are immutable within a revision';
CREATE TRIGGER trg_terminal_immutable_delete BEFORE DELETE ON component_terminals FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Component terminals are immutable within a revision';
CREATE TRIGGER trg_terminal_position_immutable_update BEFORE UPDATE ON component_terminal_positions FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Component terminal positions are immutable within a revision';
CREATE TRIGGER trg_terminal_position_immutable_delete BEFORE DELETE ON component_terminal_positions FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Component terminal positions are immutable within a revision';
CREATE TRIGGER trg_state_immutable_update BEFORE UPDATE ON component_operational_states FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Component states are immutable within a revision';
CREATE TRIGGER trg_state_immutable_delete BEFORE DELETE ON component_operational_states FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Component states are immutable within a revision';
CREATE TRIGGER trg_transition_immutable_update BEFORE UPDATE ON component_state_transitions FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Component transitions are immutable within a revision';
CREATE TRIGGER trg_transition_immutable_delete BEFORE DELETE ON component_state_transitions FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Component transitions are immutable within a revision';





