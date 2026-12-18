import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  boardKeys,
  hasSupabaseConfig,
  markOnboarded,
  patchPost,
  peopleKeys,
  postKeys,
  setPostFollow,
  setScopeFollow,
  setUserFollow,
  setVote,
} from '../api';
import { consumePendingAuthAction, setPendingReplyFocus } from '../lib/pendingAuthAction';
import { useViewer } from '../lib/viewer';
import { useToast } from '../ui';
import { useOptionalComposer } from './composer';

/**
 * Restores the action a signed-out visitor triggered (upvote, post, reply, follow)
 * once they finish signing in — whether in-place, after a Google OAuth redirect,
 * or after opening an email confirmation link that lands on `/`.
 */
export function PendingActionWatcher() {
  const { viewer } = useViewer();
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { toast } = useToast();
  const composer = useOptionalComposer();

  useEffect(() => {
    if (!viewer) return;
    const action = consumePendingAuthAction();
    if (!action) return;

    if (viewer.onboard && hasSupabaseConfig) {
      void markOnboarded().catch(() => {});
    }

    const targetPath =
      action.type === 'reply' && action.returnPath === '/'
        ? `/post/${action.postId}`
        : action.returnPath;
    const currentPath = `${location.pathname}${location.search}`;
    if (targetPath && targetPath !== currentPath) {
      void navigate(targetPath, { replace: true });
    }

    switch (action.type) {
      case 'upvote': {
        patchPost(qc, action.postId, (p) => ({
          ...p,
          voted: true,
          vote_count: p.voted ? p.vote_count : p.vote_count + 1,
          following: true,
        }));
        void setVote(action.postId, viewer.id, true)
          .then(() => {
            toast('Upvoted · you’ll get updates on this post');
            void qc.invalidateQueries({ queryKey: postKeys.all });
          })
          .catch((err) => {
            void qc.invalidateQueries({ queryKey: postKeys.all });
            toast(err instanceof Error ? err.message : 'We couldn’t save your upvote. Try again.');
          });
        return;
      }
      case 'post': {
        composer?.openComposer({ board: action.board, hub: action.hub, title: action.title });
        return;
      }
      case 'reply': {
        setPendingReplyFocus({ postId: action.postId, parentId: action.parentId ?? null });
        return;
      }
      case 'follow': {
        switch (action.target) {
          case 'board':
          case 'hub':
            void setScopeFollow(action.target, action.targetId, viewer.id, true)
              .then(() => {
                void qc.invalidateQueries({ queryKey: boardKeys.follows(viewer.id) });
                void qc.invalidateQueries({ queryKey: boardKeys.boards });
                void qc.invalidateQueries({ queryKey: ['posts', 'feed', 'following'] });
                toast(action.name ? `Following ${action.name}` : 'Following');
              })
              .catch((err) => {
                toast(err instanceof Error ? err.message : 'Something went wrong. Try again.');
              });
            return;
          case 'post':
            patchPost(qc, action.targetId, (p) => ({ ...p, following: true }));
            void setPostFollow(action.targetId, viewer.id, true)
              .then(() => {
                void qc.invalidateQueries({ queryKey: postKeys.all });
                toast('Following this post');
              })
              .catch((err) => {
                void qc.invalidateQueries({ queryKey: postKeys.all });
                toast(err instanceof Error ? err.message : 'Something went wrong. Try again.');
              });
            return;
          case 'user':
            void setUserFollow(action.targetId, viewer.id, true)
              .then(() => {
                void qc.invalidateQueries({ queryKey: peopleKeys.followed(viewer.id) });
                void qc.invalidateQueries({ queryKey: peopleKeys.stats(action.targetId) });
                toast(action.name ? `Following ${action.name}` : 'Following');
              })
              .catch((err) => {
                toast(err instanceof Error ? err.message : 'Something went wrong. Try again.');
              });
            return;
          default: {
            const _exhaustive: never = action.target;
            return _exhaustive;
          }
        }
      }
      default: {
        const _exhaustive: never = action;
        return _exhaustive;
      }
    }
  }, [viewer, location.pathname, location.search, navigate, qc, toast, composer]);

  return null;
}
