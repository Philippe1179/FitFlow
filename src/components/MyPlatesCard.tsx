import { MyPlatesDialog } from './MyPlatesDialog';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';

export function MyPlatesCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>My Plates</CardTitle>
      </CardHeader>
      <CardContent className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          Your bar and plates, for working out what to load during a workout.
        </p>
        <MyPlatesDialog trigger={<Button variant="outline">Edit</Button>} />
      </CardContent>
    </Card>
  );
}
