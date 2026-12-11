// Switchback walker statements. Shared by Python (src/walker.py) and the browser (web/src/walker.ts).
// Blocks are split on "// @name <name>". Every statement is parameterised and read-only
// (tests/test_readonly.py proves each one classifies as "r"). Dates are ISO strings in $as_of.
// Intervals are half-open: valid_from <= D < valid_to; a null valid_to is in force at the corpus end.

// @name meta
MATCH (m:Meta {id: 'meta'})
RETURN m.corpus_start AS corpus_start, m.corpus_end AS corpus_end

// @name find
MATCH (e:Entity) SEARCH e IN (FULLTEXT INDEX entity_names FOR $q LIMIT 10) SCORE AS score
RETURN e.id AS id, e.name AS name, e.entity_kind AS kind, e.aliases AS aliases, score
ORDER BY score DESC, name

// @name here
MATCH (n:Entity {id: $id})
OPTIONAL MATCH (n)-[r:OWNED_BY]-(:Entity)
  WHERE r.valid_from <= date($as_of) AND (r.valid_to IS NULL OR date($as_of) < r.valid_to)
RETURN n.id AS id, n.name AS name, n.entity_kind AS kind, n.aliases AS aliases,
       n.name_history AS name_history, n.note AS note, n.status AS status, count(r) AS edges_on_date

// @name edges
MATCH (n:Entity {id: $id})-[r:OWNED_BY]-(m:Entity)
  WHERE r.valid_from <= date($as_of) AND (r.valid_to IS NULL OR date($as_of) < r.valid_to)
RETURN r.edge_id AS edge_id, 'OWNED_BY' AS type,
       CASE WHEN startNode(r) = n THEN 'out' ELSE 'in' END AS dir,
       m.id AS to_id, m.name AS to_name, r.valid_from AS valid_from, r.valid_to AS valid_to,
       r.status AS status, r.control_type AS control_type, r.stake_note AS stake_note,
       r.evidence_id AS evidence_id, r.tx_id AS tx_id
UNION ALL
MATCH (n:Entity {id: $id})-[r:PARTICIPATED_IN]->(t:Transaction)
RETURN r.edge_id AS edge_id, 'PARTICIPATED_IN' AS type, 'out' AS dir,
       t.id AS to_id, t.name AS to_name, t.announced_date AS valid_from, t.effective_date AS valid_to,
       r.role AS status, t.tx_kind AS control_type, t.summary AS stake_note,
       r.evidence_id AS evidence_id, t.id AS tx_id

// @name step
MATCH (n:Entity {id: $id})-[r:OWNED_BY {edge_id: $edge_id}]-(m:Entity)
  WHERE r.valid_from <= date($as_of) AND (r.valid_to IS NULL OR date($as_of) < r.valid_to)
RETURN r.edge_id AS edge_id, 'OWNED_BY' AS type,
       CASE WHEN startNode(r) = n THEN 'out' ELSE 'in' END AS dir,
       n.id AS from_id, m.id AS to_id, m.name AS to_name, r.valid_from AS valid_from, r.valid_to AS valid_to,
       r.status AS status, r.control_type AS control_type, r.evidence_id AS evidence_id, r.tx_id AS tx_id,
       coalesce(r.indirect, false) AS indirect

// @name evidence
MATCH (v:Evidence {id: $id})
RETURN v.id AS id, v.doc_type AS doc_type, v.issuer AS issuer, v.accession AS accession,
       v.filing_date AS filing_date, v.section AS section, v.url AS url, v.excerpt AS excerpt, v.sha256 AS sha256

// @name parent
MATCH (n:Entity {id: $id})-[r:OWNED_BY]->(p:Entity)
  WHERE r.status = 'completed' AND r.control_type IN ['wholly_owned', 'majority', 'voting']
    AND r.valid_from <= date($as_of) AND (r.valid_to IS NULL OR date($as_of) < r.valid_to)
RETURN r.edge_id AS edge_id, p.id AS to_id

// @name ground_truth
MATCH p = SHORTEST 1 (a:Entity {id: $id})-[r:OWNED_BY WHERE r.status = 'completed'
    AND r.control_type IN ['wholly_owned', 'majority', 'voting']
    AND r.valid_from <= date($as_of) AND (r.valid_to IS NULL OR date($as_of) < r.valid_to)]->+(top:Entity)
  WHERE NOT EXISTS { (top)-[r2:OWNED_BY WHERE r2.status = 'completed'
    AND r2.control_type IN ['wholly_owned', 'majority', 'voting']
    AND r2.valid_from <= date($as_of) AND (r2.valid_to IS NULL OR date($as_of) < r2.valid_to)]->(:Entity) }
RETURN top.id AS top_id, top.name AS top_name, [n IN nodes(p) | n.id] AS node_ids,
       [x IN relationships(p) | x.edge_id] AS edge_ids

// @name stats
RETURN COUNT { MATCH (e:Entity) } AS entities, COUNT { MATCH (t:Transaction) } AS transactions,
       COUNT { MATCH (v:Evidence) } AS evidence, COUNT { MATCH (:Entity)-[r:OWNED_BY]->(:Entity) } AS owned_by,
       COUNT { MATCH (:Entity)-[r:PARTICIPATED_IN]->(:Transaction) } AS participated_in

// @name milestones
MATCH (t:Transaction)
RETURN t.id AS id, t.name AS name, t.tx_kind AS kind, t.announced_date AS announced_date, t.effective_date AS effective_date
ORDER BY effective_date

// @name lineage
MATCH (a:Entity)-[:OWNED_BY*0..6]->(x:Entity)
  WHERE a.id IN $ids
RETURN DISTINCT x.id AS id, x.name AS name, x.entity_kind AS kind

// @name intervals
MATCH (a:Entity)-[r:OWNED_BY]->(p:Entity)
  WHERE a.id IN $ids
RETURN a.id AS from_id, a.name AS from_name, p.id AS to_id, p.name AS to_name, r.edge_id AS edge_id,
       r.valid_from AS valid_from, r.valid_to AS valid_to, r.status AS status, r.control_type AS control_type,
       r.evidence_id AS evidence_id
ORDER BY from_id, valid_from

// @name latest_report
MATCH (s:Entity {id:$id})-[:REPORTED_IN]->(f:PortfolioFiling)
RETURN s.name AS subject, f.group AS reporting_group, f.date AS filing_date, f.accession AS accession,
       f.url AS url, f.excerpt AS excerpt
ORDER BY filing_date DESC LIMIT 1

// @name disclosed_group
MATCH (n:ListedName)-[r:LISTED_IN]->(f:Disclosure)-[:FILED_BY]->(g:Group)
WHERE toLower(n.name) = toLower($q) AND substring(f.period, 0, 4) = $year
RETURN g.name AS reporting_group, n.name AS legal_name, r.country AS jurisdiction, f.period AS period,
       f.accession AS accession, f.url AS url
ORDER BY jurisdiction

// @name company_find
MATCH (n:ListedName) SEARCH n IN (FULLTEXT INDEX listed_names FOR $q LIMIT 12) SCORE AS score
RETURN n.id AS id, n.name AS name, score
ORDER BY score DESC, name

// @name company_history
MATCH (n:ListedName {id: $id})-[r:LISTED_IN]->(f:Disclosure)-[:FILED_BY]->(g:Group)
OPTIONAL MATCH (g)-[:SAME_AS]->(e:Entity)
RETURN n.name AS name, g.id AS group_id, g.name AS group_name, e.id AS entity_id, f.period AS period,
       f.filing_date AS filing_date, f.accession AS accession, f.url AS url, r.country AS country
ORDER BY period, group_name

// @name changed_hands
MATCH (n:ListedName)-[:LISTED_IN]->(f:Disclosure)-[:FILED_BY]->(g:Group)
WITH n, g, min(f.period) AS first, max(f.period) AS last
ORDER BY first
WITH n, collect({group: g.name, first: first, last: last}) AS spans
WHERE size(spans) > 1
RETURN n.id AS id, n.name AS name, spans
ORDER BY name

// @name group_years
MATCH (f:Disclosure)-[:FILED_BY]->(g:Group)
OPTIONAL MATCH (n:ListedName)-[:LISTED_IN]->(f)
RETURN g.id AS group_id, g.name AS group_name, g.ticker AS ticker, f.period AS period, f.accession AS accession,
       f.url AS url, count(n) AS listed
ORDER BY group_name, period

// @name group_diff
MATCH (g:Group {id: $gid})<-[:FILED_BY]-(a:Disclosure {period: $from}), (g)<-[:FILED_BY]-(b:Disclosure {period: $to})
CALL {
  WITH a, b
  MATCH (n:ListedName)-[:LISTED_IN]->(b) WHERE NOT (n)-[:LISTED_IN]->(a)
  RETURN n.name AS name, 'joined' AS change
  UNION
  WITH a, b
  MATCH (n:ListedName)-[:LISTED_IN]->(a) WHERE NOT (n)-[:LISTED_IN]->(b)
  RETURN n.name AS name, 'left' AS change
}
RETURN change, name
ORDER BY change, name
