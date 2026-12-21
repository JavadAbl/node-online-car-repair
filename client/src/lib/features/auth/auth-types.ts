export type AuthState = {
  accessToken: string | null;
  refreshToken: string | null;
  tokenObject: any | null;
  isAuth: boolean;
  user: UserDto | null;
  role: string | null;
  isCustomer: boolean;
};

export interface UserDto {
  id: number;
  mobile: string;
  isCustomer?: boolean;
}

export interface AuthDto {
  accessToken: string;
  refreshToken: string;
}
