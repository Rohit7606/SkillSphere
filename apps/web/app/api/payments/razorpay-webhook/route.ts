import { checkout } from '../../../../lib/checkout';
export function POST(req: Request) {
  return checkout(req, 'webhook');
}
