"use client";

import { useEffect, useRef, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import {
  fullRows,
  mergeOrder,
  moveTo,
  parseSaved,
  storageKey,
} from "@/lib/modules/order";
import { onSettingsChange, readSetting, writeSetting } from "@/lib/settings";

export interface ModuleItem {
  id: string;
  title: string;
  node: React.ReactNode;
  /** takes the whole row of the two-column layout */
  wide?: boolean;
}

interface Labels {
  /** keyboard entry into edit mode (only visible on focus) */
  edit: string;
  done: string;
  reset: string;
  /** shown while editing */
  hint: string;
  /** shown under the modules: long-press to rearrange */
  tip: string;
  /** aria-roledescription of a module while editing */
  drag: string;
}

// Long press that starts a drag (and edit mode) outside edit mode; inside edit mode a short
// press is enough, while still letting a quick swipe scroll the page.
const LONG_PRESS_MS = 450;
const EDIT_PRESS_MS = 120;

// Home-screen style reordering: long-press any module to enter edit mode (modules wiggle) and
// drag it; the others make room. "完成", Esc or a tap outside the modules leaves edit mode.
// The server HTML uses the default order; the saved order is applied after mount.
export default function ModuleList({
  page,
  items,
  labels,
  bento = false,
  loose = false,
}: {
  page: string;
  items: ModuleItem[];
  labels: Labels;
  /** two columns on wide screens, no row left half empty (lib/modules/order.ts) */
  bento?: boolean;
  /** modules in a row keep their own height */
  loose?: boolean;
}) {
  const defaults = items.map((i) => i.id);
  const [order, setOrder] = useState<string[]>(defaults);
  const [editing, setEditing] = useState(false);
  // a click that ends a long press must not reach the module's own buttons and links
  const swallowClick = useRef(false);
  const byId = new Map(items.map((i) => [i.id, i]));
  const key = storageKey(page);
  const defaultsKey = defaults.join(",");

  useEffect(() => {
    const read = () => setOrder(mergeOrder(parseSaved(readSetting(key)), defaultsKey.split(",")));
    read();
    return onSettingsChange(read);
  }, [key, defaultsKey]);

  // leave edit mode on a tap outside the modules or on Esc
  useEffect(() => {
    if (!editing) return;
    const onDown = (e: PointerEvent) => {
      const el = e.target as Element | null;
      if (!el?.closest("[data-module], [data-module-bar]")) setEditing(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEditing(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [editing]);

  const save = (next: string[]) => {
    setOrder(next);
    writeSetting(key, JSON.stringify(next));
  };

  const reset = () => {
    setOrder(defaults);
    writeSetting(key, null);
  };

  const delay = editing ? EDIT_PRESS_MS : LONG_PRESS_MS;
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { delay, tolerance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const onDragStart = () => {
    swallowClick.current = true;
    if (!editing) navigator.vibrate?.(10);
    setEditing(true);
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    // the click event follows pointerup; release the guard just after it
    setTimeout(() => (swallowClick.current = false), 0);
    if (!over || active.id === over.id) return;
    save(
      moveTo(
        order,
        order.indexOf(String(active.id)),
        order.indexOf(String(over.id)),
      ),
    );
  };

  const shown = order.filter((id) => byId.has(id));
  const full = fullRows(shown, shown.filter((id) => byId.get(id)?.wide));

  const button =
    "rounded-full border border-rule bg-surface px-3 py-1.5 text-sm text-ink-soft shadow-sm hover:text-ink";

  return (
    <div
      className={bento ? `module-bento ${loose ? "module-loose" : ""}` : "space-y-5 sm:space-y-6"}
      onClickCapture={(e) => {
        if (swallowClick.current) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      {editing && (
        <div
          data-module-bar
          className="sticky top-16 z-20 flex items-center justify-between gap-3 rounded-full bg-surface/95 py-1.5 pl-4 pr-1.5 shadow-md backdrop-blur"
        >
          <p className="text-xs text-muted">{labels.hint}</p>
          <span className="flex shrink-0 gap-2">
            <button type="button" className={button} onClick={reset}>
              {labels.reset}
            </button>
            <button
              type="button"
              className="rounded-full bg-navy px-4 py-1.5 text-sm font-medium text-white"
              onClick={() => setEditing(false)}
            >
              {labels.done}
            </button>
          </span>
        </div>
      )}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setTimeout(() => (swallowClick.current = false), 0)}
        accessibility={{
          screenReaderInstructions: { draggable: labels.hint },
        }}
      >
        <SortableContext items={order} strategy={bento ? rectSortingStrategy : verticalListSortingStrategy}>
          {order.map((id, i) => {
            const item = byId.get(id);
            return item ? (
              <SortableModule
                key={id}
                item={item}
                editing={editing}
                full={full.has(id)}
                odd={i % 2 === 1}
                roleLabel={labels.drag}
              />
            ) : null;
          })}
        </SortableContext>
      </DndContext>
      {!editing && (
        <p className="module-tip flex justify-center gap-3 pt-1 text-xs text-muted">
          <button
            type="button"
            className="sr-only rounded-full px-3 py-1.5 focus:not-sr-only"
            onClick={() => setEditing(true)}
          >
            {labels.edit}
          </button>
          <span aria-hidden="true">{labels.tip}</span>
        </p>
      )}
    </div>
  );
}

function SortableModule({
  item,
  editing,
  full,
  odd,
  roleLabel,
}: {
  item: ModuleItem;
  editing: boolean;
  full: boolean;
  odd: boolean;
  roleLabel: string;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });
  // keyboard dragging only on the focused module itself in edit mode, so Enter or Space on a
  // button inside a module keeps working
  const { onKeyDown, ...pointer } = listeners ?? {};
  return (
    <div
      ref={setNodeRef}
      data-module={item.id}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
      }}
      className={`module-slot ${full ? "module-full" : ""} relative min-w-0 ${isDragging ? "z-30" : ""} ${editing ? "select-none" : ""}`}
      {...pointer}
      {...(editing
        ? { ...attributes, "aria-roledescription": roleLabel, "aria-label": item.title }
        : {})}
      onKeyDown={(e) => {
        if (editing && e.target === e.currentTarget) onKeyDown?.(e);
      }}
      onContextMenu={editing ? (e) => e.preventDefault() : undefined}
    >
      <div
        className={
          editing
            ? `module-wiggle rounded-[1.375rem] [&_*]:pointer-events-none ${odd ? "module-wiggle-odd" : ""} ${isDragging ? "module-lifted" : ""}`
            : undefined
        }
      >
        {item.node}
      </div>
    </div>
  );
}
