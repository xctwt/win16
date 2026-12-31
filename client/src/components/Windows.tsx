import { memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import Draggable from 'react-draggable';
import { X } from 'lucide-react';
import { useWindowState, type WindowId } from '@/lib/windowContext';
import { findFreeSpot, keepOnScreen, type Point, type Rect } from '@/lib/windowPlacement';

interface WindowProps {
  title: string;
  children: ReactNode;
  windowId: WindowId;
}

const placed = new Map<WindowId, Rect>();

const screenSize = () => ({ width: window.innerWidth, height: window.innerHeight });
const iconsEdge = () => document.querySelector('.desktop-icons')?.getBoundingClientRect().right ?? 0;

export const Window = memo(function Window({ title, children, windowId }: WindowProps) {
  const { closeWindow, focusWindow, windowStates } = useWindowState();
  const nodeRef = useRef<HTMLDivElement>(null);
  const draggedRef = useRef(false);
  const [position, setPosition] = useState<Point>({ x: 0, y: 0 });
  const windowState = windowStates[windowId];

  useLayoutEffect(() => {
    const node = nodeRef.current;
    if (!node) return;
    const size = () => ({ width: node.offsetWidth, height: node.offsetHeight });
    const moveTo = (point: Point) => {
      placed.set(windowId, { ...point, ...size() });
      setPosition((prev) => (prev.x === point.x && prev.y === point.y ? prev : point));
    };
    const fit = () => {
      const current = placed.get(windowId);
      if (current) moveTo(keepOnScreen({ ...current, ...size() }, screenSize()));
    };

    moveTo(findFreeSpot(size(), [...placed.values()], screenSize(), iconsEdge()));
    const observer = new ResizeObserver(() => {
      if (!draggedRef.current) fit();
    });
    observer.observe(node);
    window.addEventListener('resize', fit);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', fit);
      placed.delete(windowId);
    };
  }, [windowId]);

  useEffect(() => {
    const current = placed.get(windowId);
    if (current) placed.set(windowId, { ...current, ...position });
  }, [windowId, position]);

  if (!windowState.isOpen) return null;

  const handleClose = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    e.stopPropagation();
    closeWindow(windowId);
  };

  const handleFocus = () => focusWindow(windowId);

  return (
    <Draggable
      nodeRef={nodeRef}
      handle=".cs-titlebar"
      position={position}
      onDrag={(_, { x, y }) => {
        draggedRef.current = true;
        setPosition({ x, y });
      }}
    >
      <div
        ref={nodeRef}
        className="cs-window"
        style={{ zIndex: windowState.zIndex, position: 'absolute', touchAction: 'none' }}
        onMouseDownCapture={handleFocus}
        onTouchStartCapture={handleFocus}
      >
        <div className="cs-titlebar">
          <span>{title}</span>
          <button
            className="cs-close-button"
            onClick={handleClose}
            onTouchEnd={handleClose}
            style={{ touchAction: 'manipulation' }}
          >
            <X size={14} />
          </button>
        </div>
        <div className="cs-content">{children}</div>
      </div>
    </Draggable>
  );
});
