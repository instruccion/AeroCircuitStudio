-- PREPARADO, NO EJECUTADO. No es una migración automática.
-- Ejecutar únicamente mediante la orquestación de recuperación que valida el
-- esquema exacto de aerocircuit_studio_test y la ausencia previa de cada trigger.
-- No editar api/migrations/0001_core_schema.sql ni su checksum original.
--
-- Reconciliación intencional de política: el SQL 0001 original bloquea drafts y
-- no bloquea INSERT en revisiones publicadas. Aquí solo lifecycle='draft' puede
-- mutarse; cualquier otro estado queda bloqueado (fail-closed). Se conservan
-- los 10 nombres presentes en 0001. Se agregan 2 guardas de ciclo de vida para
-- component_revisions (no estaban en 0001) y 5 guardas INSERT para cerrar la
-- vía de modificación de payload publicado.

DELIMITER $$

CREATE TRIGGER trg_revision_immutable_update BEFORE UPDATE ON component_revisions FOR EACH ROW
BEGIN
  IF BINARY OLD.lifecycle <> BINARY 'draft' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only draft revision payload may be mutated';
  END IF;
END$$

CREATE TRIGGER trg_revision_immutable_delete BEFORE DELETE ON component_revisions FOR EACH ROW
BEGIN
  IF BINARY OLD.lifecycle <> BINARY 'draft' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only draft revision payload may be mutated';
  END IF;
END$$

CREATE TRIGGER trg_representation_immutable_update BEFORE UPDATE ON component_representations FOR EACH ROW
BEGIN
  IF NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = OLD.revision_id AND BINARY lifecycle = BINARY 'draft')
     OR NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = NEW.revision_id AND BINARY lifecycle = BINARY 'draft') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only draft revision payload may be mutated';
  END IF;
END$$

CREATE TRIGGER trg_representation_immutable_delete BEFORE DELETE ON component_representations FOR EACH ROW
BEGIN
  IF NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = OLD.revision_id AND BINARY lifecycle = BINARY 'draft') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only draft revision payload may be mutated';
  END IF;
END$$

CREATE TRIGGER trg_terminal_immutable_update BEFORE UPDATE ON component_terminals FOR EACH ROW
BEGIN
  IF NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = OLD.revision_id AND BINARY lifecycle = BINARY 'draft')
     OR NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = NEW.revision_id AND BINARY lifecycle = BINARY 'draft') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only draft revision payload may be mutated';
  END IF;
END$$

CREATE TRIGGER trg_terminal_immutable_delete BEFORE DELETE ON component_terminals FOR EACH ROW
BEGIN
  IF NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = OLD.revision_id AND BINARY lifecycle = BINARY 'draft') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only draft revision payload may be mutated';
  END IF;
END$$

CREATE TRIGGER trg_terminal_position_immutable_update BEFORE UPDATE ON component_terminal_positions FOR EACH ROW
BEGIN
  IF NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = OLD.revision_id AND BINARY lifecycle = BINARY 'draft')
     OR NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = NEW.revision_id AND BINARY lifecycle = BINARY 'draft') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only draft revision payload may be mutated';
  END IF;
END$$

CREATE TRIGGER trg_terminal_position_immutable_delete BEFORE DELETE ON component_terminal_positions FOR EACH ROW
BEGIN
  IF NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = OLD.revision_id AND BINARY lifecycle = BINARY 'draft') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only draft revision payload may be mutated';
  END IF;
END$$

CREATE TRIGGER trg_state_immutable_update BEFORE UPDATE ON component_operational_states FOR EACH ROW
BEGIN
  IF NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = OLD.revision_id AND BINARY lifecycle = BINARY 'draft')
     OR NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = NEW.revision_id AND BINARY lifecycle = BINARY 'draft') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only draft revision payload may be mutated';
  END IF;
END$$

CREATE TRIGGER trg_state_immutable_delete BEFORE DELETE ON component_operational_states FOR EACH ROW
BEGIN
  IF NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = OLD.revision_id AND BINARY lifecycle = BINARY 'draft') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only draft revision payload may be mutated';
  END IF;
END$$

CREATE TRIGGER trg_transition_immutable_update BEFORE UPDATE ON component_state_transitions FOR EACH ROW
BEGIN
  IF NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = OLD.revision_id AND BINARY lifecycle = BINARY 'draft')
     OR NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = NEW.revision_id AND BINARY lifecycle = BINARY 'draft') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only draft revision payload may be mutated';
  END IF;
END$$

CREATE TRIGGER trg_transition_immutable_delete BEFORE DELETE ON component_state_transitions FOR EACH ROW
BEGIN
  IF NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = OLD.revision_id AND BINARY lifecycle = BINARY 'draft') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only draft revision payload may be mutated';
  END IF;
END$$

CREATE TRIGGER trg_representation_immutable_insert BEFORE INSERT ON component_representations FOR EACH ROW
BEGIN
  IF NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = NEW.revision_id AND BINARY lifecycle = BINARY 'draft') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only draft revision payload may be mutated';
  END IF;
END$$

CREATE TRIGGER trg_terminal_immutable_insert BEFORE INSERT ON component_terminals FOR EACH ROW
BEGIN
  IF NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = NEW.revision_id AND BINARY lifecycle = BINARY 'draft') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only draft revision payload may be mutated';
  END IF;
END$$

CREATE TRIGGER trg_terminal_position_immutable_insert BEFORE INSERT ON component_terminal_positions FOR EACH ROW
BEGIN
  IF NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = NEW.revision_id AND BINARY lifecycle = BINARY 'draft') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only draft revision payload may be mutated';
  END IF;
END$$

CREATE TRIGGER trg_state_immutable_insert BEFORE INSERT ON component_operational_states FOR EACH ROW
BEGIN
  IF NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = NEW.revision_id AND BINARY lifecycle = BINARY 'draft') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only draft revision payload may be mutated';
  END IF;
END$$

CREATE TRIGGER trg_transition_immutable_insert BEFORE INSERT ON component_state_transitions FOR EACH ROW
BEGIN
  IF NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = NEW.revision_id AND BINARY lifecycle = BINARY 'draft') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only draft revision payload may be mutated';
  END IF;
END$$

DELIMITER ;
