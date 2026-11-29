/*
  AreasCanvas.jsx — your Areas as boxes you can wire up.

  Three columns: top-level Areas, their sub-areas, and your Google
  calendars. Lines show what sits under what, and which calendar an Area
  sends its tasks to. Like a workflow editor:

    drag from an Area's right edge to a calendar    send it there
    drag from an Area to another Area               make it a sub-area
    click a line, then Delete (or Backspace)        undo that link
    drag a box                                      it stays where you put it
    the pencil on a box                             edit it in the pop-up
    + on a top-level Area                           add a sub-area

  The rules for lines are in lib/areaGraph.js; this only draws them and
  reports. Built on React Flow (@xyflow/react).

  The canvas starts afresh (a new key) whenever the Areas or calendars
  change, from the saved positions, so it never shows a stale picture.
*/

import { useCallback } from 'react'
import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  applyNodeChanges,
  useEdgesState,
  useNodesState,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { CalendarIcon, PencilIcon, PlusIcon } from 'lucide-react'
import { STATUS_NAMES } from '../lib/areas.js'
import { buildGraph, connectionChange, readNodeId, removalChange } from '../lib/areaGraph.js'

function AreaNode({ data }) {
  const { area, hex, isSub, calendar, onEdit, onAddSub } = data
  return (
    <div className={isSub ? 'cv-node cv-sub' : 'cv-node'} style={{ '--c': hex }}>
      <Handle type="target" position={Position.Left} />
      <div className="cv-row">
        <span className="dot" style={{ backgroundColor: hex }} />
        <span className="cv-name">{area.name}</span>
        <button type="button" className="cv-icon nodrag" onClick={() => onEdit(area.id)} aria-label={`Edit ${area.name}`}>
          <PencilIcon />
        </button>
        {!isSub && (
          <button type="button" className="cv-icon nodrag" onClick={() => onAddSub(area.id)} aria-label={`Add a sub-area to ${area.name}`}>
            <PlusIcon />
          </button>
        )}
      </div>
      <div className="cv-meta">
        {area.prefix && <span className="cv-prefix">{area.prefix} ·</span>}
        <span>→ {calendar}</span>
        {!isSub && <span>{STATUS_NAMES[area.status]}</span>}
      </div>
      <Handle type="source" position={Position.Right} />
    </div>
  )
}

function CalendarNode({ data }) {
  return (
    <div className="cv-node cv-calendar">
      <Handle type="target" position={Position.Left} />
      <div className="cv-row">
        <CalendarIcon className="cv-cal-icon" />
        <span className="cv-name">{data.calendar.name}</span>
      </div>
    </div>
  )
}

const NODE_TYPES = { area: AreaNode, calendar: CalendarNode }

function Canvas({ graph, onChangeArea, onMove, onProblem }) {
  const [nodes, setNodes] = useNodesState(graph.nodes)
  const [edges, , onEdgesChange] = useEdgesState(graph.edges)

  // Moving a box is kept locally while dragging, and saved when let go.
  const onNodesChange = useCallback((changes) => setNodes((current) => applyNodeChanges(changes, current)), [setNodes])

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={NODE_TYPES}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onNodeDragStop={(_event, node) => onMove(node.id, node.position)}
      onConnect={(connection) => {
        const result = connectionChange(graph.areas, connection.source, connection.target)
        if (result.error) return onProblem(result.error)
        onChangeArea(result.id, result.changes)
      }}
      onEdgesDelete={(deleted) => {
        for (const edge of deleted) {
          const result = removalChange(edge)
          if (result) onChangeArea(result.id, result.changes)
        }
      }}
      // Only lines can be deleted from the keyboard; Areas are deleted in
      // their pop-up, where Undo and archiving apply.
      onBeforeDelete={async ({ edges: deleting }) => ({ nodes: [], edges: deleting })}
      deleteKeyCode={['Backspace', 'Delete']}
      isValidConnection={(connection) => readNodeId(connection.source).kind === 'area' || readNodeId(connection.target).kind === 'area'}
      fitView
      fitViewOptions={{ padding: 0.1 }}
      // Far enough out to see a dozen Areas at once.
      minZoom={0.2}
      colorMode="system"
      proOptions={{ hideAttribution: true }}
    >
      <Background gap={20} />
      <Controls showInteractive={false} />
    </ReactFlow>
  )
}

function AreasCanvas({ areas, calendars, positions, onEdit, onAddSub, onChangeArea, onMove, onProblem }) {
  const built = buildGraph(areas, calendars, positions)
  const graph = {
    areas: areas,
    edges: built.edges,
    nodes: built.nodes.map((node) =>
      node.type === 'area' ? { ...node, data: { ...node.data, onEdit: onEdit, onAddSub: onAddSub } } : node,
    ),
  }
  // A new picture whenever what's drawn changes.
  const key = JSON.stringify([built.nodes.map((node) => [node.id, node.position, node.data.calendar ?? '', node.data.hex ?? '', node.data.area?.name ?? '', node.data.area?.prefix ?? '', node.data.area?.status ?? '']), built.edges.map((edge) => edge.id + edge.target)])

  return (
    <div className="cv" aria-label="Areas canvas">
      <Canvas key={key} graph={graph} onChangeArea={onChangeArea} onMove={onMove} onProblem={onProblem} />
    </div>
  )
}

export default AreasCanvas
