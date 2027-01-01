import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthTokenPayload, verifyCredentials } from './credentials';

@Injectable()
export class AuthService {
  constructor(private readonly jwtService: JwtService) {}

  async login(email: string, password: string): Promise<{ access_token: string }> {
    const user = await verifyCredentials(email, password);
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const payload: AuthTokenPayload = { sub: user.id, email: user.email };
    return { access_token: await this.jwtService.signAsync(payload) };
  }
}
