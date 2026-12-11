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
       f.filing_date AS filing_date, f.accession AS accession, f.url AS url, r.country AS country,
       f.valid_to AS valid_to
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

// ---- Walking the disclosure layer -------------------------------------------------------
// A listed company has one kind of legal move: LISTED_IN, to the group whose Exhibit 21 is current
// on the date. A list is current from its own date until d.valid_to (the group's next list, one
// year, or the group's next reviewed transaction: see build_graph.listing_windows). The move lands
// on the group's id, which is the hand-checked entity's id when the two are the SAME_AS.

// @name listed_here
MATCH (n:ListedName {id: $id})
OPTIONAL MATCH (n)-[:LISTED_IN]->(d:Disclosure) WHERE d.period <= $as_of AND date($as_of) < d.valid_to
RETURN n.id AS id, n.name AS name, 'listed_company' AS kind, [] AS aliases, null AS name_history,
       null AS note, null AS status, count(DISTINCT d) AS edges_on_date

// @name group_here
MATCH (g:Group {id: $id})
RETURN g.id AS id, g.name AS name, 'listed_group' AS kind, [] AS aliases, null AS name_history,
       null AS note, null AS status, 0 AS edges_on_date

// @name listed_edges
MATCH (n:ListedName {id: $id})-[r:LISTED_IN]->(d:Disclosure)-[:FILED_BY]->(g:Group)
  WHERE d.period <= $as_of AND date($as_of) < d.valid_to
WITH n, d, g, collect(r.country) AS countries
RETURN 'listed:' + d.accession AS edge_id, 'LISTED_IN' AS type, 'out' AS dir, g.id AS to_id, g.name AS to_name,
       d.period AS valid_from, d.valid_to AS valid_to, 'completed' AS status, 'listed' AS control_type,
       countries[0] AS stake_note, d.accession AS evidence_id, null AS tx_id

// @name listed_step
MATCH (n:ListedName {id: $id})-[:LISTED_IN]->(d:Disclosure {accession: $accession})-[:FILED_BY]->(g:Group)
  WHERE d.period <= $as_of AND date($as_of) < d.valid_to
RETURN DISTINCT 'listed:' + d.accession AS edge_id, 'LISTED_IN' AS type, 'out' AS dir, n.id AS from_id,
       g.id AS to_id, g.name AS to_name, d.period AS valid_from, d.valid_to AS valid_to, 'completed' AS status,
       'listed' AS control_type, d.accession AS evidence_id, null AS tx_id, true AS indirect

// @name disclosure
MATCH (d:Disclosure {accession: $id})-[:FILED_BY]->(g:Group)
RETURN d.accession AS id, 'Exhibit 21' AS doc_type, g.name AS issuer, d.accession AS accession,
       d.filing_date AS filing_date, 'Exhibit 21, subsidiaries at ' + d.period AS section, d.url AS url,
       d.period AS period, d.sha256 AS sha256

// ---- Following a deal across both layers --------------------------------------------------
// A group that was bought or split stops filing. From its last Exhibit 21, follow every company to the
// next group that lists it, and every hand-checked outlet to the owner at the top of its chain.

// @name deal_groups
MATCH (g:Group)-[:SAME_AS]->(:Entity)-[p:PARTICIPATED_IN]->(t:Transaction)
  WHERE p.role IN ['target', 'parent']
MATCH (g)<-[:FILED_BY]-(d:Disclosure)
WITH g, t, max(d.period) AS last_list
  WHERE t.effective_date > date(last_list)
RETURN g.id AS group_id, g.name AS group_name, last_list, t.id AS tx_id, t.name AS tx_name,
       t.effective_date AS effective_date, t.summary AS summary
ORDER BY group_name, effective_date

// @name deal_moves
MATCH (g:Group {id: $gid})<-[:FILED_BY]-(x:Disclosure)
WITH g, max(x.period) AS last_list
MATCH (g)<-[:FILED_BY]-(b:Disclosure {period: last_list})<-[:LISTED_IN]-(n:ListedName)
WITH DISTINCT g, b, n
OPTIONAL MATCH (n)-[:LISTED_IN]->(a:Disclosure)-[:FILED_BY]->(h:Group)
  WHERE h.id <> g.id AND a.period > b.period
WITH b, n, h, a ORDER BY a.period
WITH b, n, h, collect(a)[0] AS a
RETURN n.id AS id, n.name AS name, b.period AS from_period, b.accession AS from_accession, b.url AS from_url,
       h.id AS to_id, h.name AS to_name, a.period AS to_period, a.accession AS to_accession, a.url AS to_url
ORDER BY to_name, name

// @name deal_outlets
MATCH (o:Entity)-[r:OWNED_BY WHERE r.status = 'completed' AND r.control_type IN ['wholly_owned', 'majority', 'voting']
    AND r.valid_from <= date($before) AND (r.valid_to IS NULL OR date($before) < r.valid_to)]->+(:Entity {id: $gid})
WITH DISTINCT o
MATCH p = SHORTEST 1 (o)-[q:OWNED_BY WHERE q.status = 'completed' AND q.control_type IN ['wholly_owned', 'majority', 'voting']
    AND q.valid_from <= date($after) AND (q.valid_to IS NULL OR date($after) < q.valid_to)]->+(top:Entity)
  WHERE NOT EXISTS { (top)-[z:OWNED_BY WHERE z.status = 'completed' AND z.control_type IN ['wholly_owned', 'majority', 'voting']
    AND z.valid_from <= date($after) AND (z.valid_to IS NULL OR date($after) < z.valid_to)]->(:Entity) }
RETURN o.id AS id, o.name AS name, top.id AS to_id, top.name AS to_name, length(p) AS hops
ORDER BY to_name, name

// @name owner_names
MATCH (e:Entity) RETURN e.name AS name
UNION
MATCH (g:Group) RETURN g.name AS name
