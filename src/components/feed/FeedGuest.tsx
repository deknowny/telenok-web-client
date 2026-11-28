// The web client before signing in: the feed is open to everyone. On a wide screen sign-in (Web A's
// own QR code or phone number) sits in the left column, where the chats will be, and the feed on the
// right; on a phone the feed takes the screen and «Войти» opens sign-in.

import { memo, useEffect, useState } from '../../lib/teact/teact';

import Auth from '../auth/Auth';
import Button from '../ui/Button';
import Feed from './Feed';

import './FeedGuest.scss';

const NARROW = '(max-width: 600px)';

const FeedGuest = () => {
  const [isNarrow, setIsNarrow] = useState(() => window.matchMedia(NARROW).matches);
  const [isSigningIn, setIsSigningIn] = useState(false);

  useEffect(() => {
    const query = window.matchMedia(NARROW);
    const onChange = () => setIsNarrow(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  if (isNarrow && isSigningIn) {
    return (
      <div className="FeedGuest FeedGuest-signin">
        <Button
          round
          size="smaller"
          color="translucent"
          className="FeedGuest-back"
          ariaLabel="Назад"
          onClick={() => setIsSigningIn(false)}
        >
          <i className="icon icon-arrow-left" />
        </Button>
        <Auth />
      </div>
    );
  }

  return (
    <div className="FeedGuest">
      {!isNarrow && (
        <div className="FeedGuest-column">
          <div className="FeedGuest-signin-title">Войдите, чтобы открыть чаты</div>
          <Auth />
        </div>
      )}
      <div className="FeedGuest-feed">
        <Feed variant="page" />
        {isNarrow && (
          <div className="FeedGuest-bar">
            <span>Войдите, чтобы открыть чаты</span>
            <Button size="smaller" pill className="FeedGuest-bar-button" onClick={() => setIsSigningIn(true)}>
              Войти
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default memo(FeedGuest);
