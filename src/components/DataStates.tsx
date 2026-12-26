import { Button, Card, MessageBar, MessageBarBody, MessageBarTitle, Skeleton, SkeletonItem, Title3, Body1 } from '@fluentui/react-components';
import { ArrowClockwiseRegular, CartRegular, WarningRegular } from '@fluentui/react-icons';

export function LoadingCards() {
  return <div className="menu-grid" role="status" aria-live="polite" aria-busy="true" aria-label="Loading menu items">{[1, 2, 3, 4].map((item) => <Card key={item} className="menu-card"><Skeleton><SkeletonItem className="skeleton-photo" /><SkeletonItem size={16} /><SkeletonItem size={12} /><SkeletonItem size={20} /></Skeleton></Card>)}</div>;
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return <Card className="empty-card"><CartRegular className="empty-icon" /><Title3>{title}</Title3><Body1>{body}</Body1>{action}</Card>;
}

export function ErrorState({ message, retry }: { message: string; retry: () => void }) {
  return <MessageBar intent="error" className="error-banner"><WarningRegular /><div><MessageBarTitle>We couldn’t load this just now</MessageBarTitle><MessageBarBody>{message}</MessageBarBody></div><Button appearance="secondary" icon={<ArrowClockwiseRegular />} onClick={retry}>Try again</Button></MessageBar>;
}
